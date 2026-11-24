import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
} from "@react-native-firebase/auth";
import NetInfo from "@react-native-community/netinfo";
import * as Crypto from "expo-crypto";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api } from "./api";
import Assistant from "./Assistant";
import { indiaDate, replayDrafts, taskCounts, type SendError } from "./core";
import Families from "./Families";
import { translator } from "./i18n";
import Login from "./Login";
import Profile from "./Profile";
import RecordForm, { type RecordFields } from "./RecordForm";
import Reports from "./Reports";
import Schedule from "./Schedule";
import {
  clearSnapshot,
  loadDrafts,
  loadSnapshot,
  saveDrafts,
  saveSnapshot,
} from "./storage";
import { Admin, Team } from "./Team";
import {
  defaultPreferences,
  type Beneficiary,
  type Draft,
  type Language,
  type Preferences,
  type Profile as UserProfile,
  type Task,
} from "./types";
import { Button, Card, colors, styles, Text } from "./ui";
import WorkflowHub from "./WorkflowHub";
import { LocaleProvider } from "./locale";
import {
  foregroundNotifications,
  removeNotifications,
  scheduleLocalReminders,
} from "./notifications";
type Tab =
  | "home"
  | "assistant"
  | "families"
  | "schedule"
  | "reports"
  | "profile"
  | "team"
  | "admin"
  | "tools";
const tabSymbols: Record<Tab, string> = {
  home: "⌂",
  assistant: "◎",
  families: "♧",
  schedule: "▦",
  reports: "≡",
  profile: "○",
  team: "♧",
  admin: "▦",
  tools: "+",
};
export default function App() {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [privateScreen, setPrivateScreen] = useState(false);
  const [initialLanguage, setInitialLanguage] = useState<Language>("en");
  useEffect(
    () => onAuthStateChanged(getAuth(), (user) => setUid(user?.uid ?? null)),
    [],
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setPrivateScreen(state !== "active"),
    );
    return () => subscription.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.app}>
        <StatusBar style="dark" />
        {uid === undefined ? (
          <ActivityIndicator style={{ flex: 1 }} color={colors.green} />
        ) : uid ? (
          <Workspace key={uid} uid={uid} initialLanguage={initialLanguage} />
        ) : (
          <Login onLanguageChange={setInitialLanguage} />
        )}
        {privateScreen && (
          <View
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: colors.background,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={styles.title}>ASHA Saathi</Text>
            <Text style={styles.small}>Workspace hidden while inactive.</Text>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
function Workspace({
  uid,
  initialLanguage,
}: {
  uid: string;
  initialLanguage: Language;
}) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [people, setPeople] = useState<Beneficiary[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [online, setOnline] = useState(false);
  const [cached, setCached] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [voiceReport, setVoiceReport] = useState<
    import("./types").Report | null
  >(null);
  const [carePerson, setCarePerson] = useState("");
  const [form, setForm] = useState<{
    mode: "visit" | "task";
    person?: Beneficiary;
  } | null>(null);
  const syncLock = useRef(false);
  const mutationsLock = useRef(false);
  const draftRef = useRef<Draft[]>([]);
  const preferences = { ...defaultPreferences, ...profile?.preferences };
  const t = translator(preferences.interface);
  const persistDrafts = useCallback(
    async (next: Draft[]) => {
      await saveDrafts(uid, next);
      draftRef.current = next;
      setDrafts(next);
    },
    [uid],
  );
  const fetchSnapshot = useCallback(async () => {
    const me = await api<UserProfile>("/me");
    const assertAccount = () => {
      if (me.id !== uid || getAuth().currentUser?.uid !== uid) {
        const failure: SendError = new Error(
          "Account changed. Reopen your workspace.",
        );
        failure.status = 401;
        throw failure;
      }
    };
    assertAccount();
    if (!me.preferences.interface) {
      me.preferences = await api<Preferences>("/me/preferences", "PATCH", {
        ...defaultPreferences,
        interface: initialLanguage,
        speech: initialLanguage,
        response: initialLanguage,
      });
    }
    const [beneficiaries, followups] =
      me.role === "admin"
        ? [[], []]
        : await Promise.all([
            api<Beneficiary[]>("/beneficiaries"),
            api<Task[]>("/tasks"),
          ]);
    assertAccount();
    setProfile(me);
    setPeople(beneficiaries);
    setTasks(followups);
    void scheduleLocalReminders(
      me.preferences.push_reminders ? followups : [],
    ).catch(() => undefined);
    setCached(false);
    const timestamp = new Date().toISOString();
    setSavedAt(timestamp);
    if (me.role === "worker") {
      await saveSnapshot(uid, {
        profile: me,
        beneficiaries,
        tasks: followups,
        savedAt: timestamp,
      });
    }
    return me;
  }, [initialLanguage, uid]);
  const sync = useCallback(async () => {
    if (syncLock.current || mutationsLock.current) return;
    syncLock.current = true;
    setBusy(true);
    setError("");
    try {
      // Revalidate role/access before replaying anything from local storage.
      const current = await fetchSnapshot();
      if (current.role === "worker") {
        await replayDrafts(
          draftRef.current,
          (draft) => api(draft.path, draft.method, draft.body),
          persistDrafts,
        );
        await fetchSnapshot();
        await api("/sync/status", "POST", {
          pending_count: draftRef.current.length,
          error_category: draftRef.current.some((d) => d.error)
            ? "conflict"
            : "",
        });
      }
    } catch (failure) {
      const problem = failure as SendError;
      if (problem.status === 401 || problem.status === 403) {
        setProfile(null);
        setPeople([]);
        setTasks([]);
        await clearSnapshot(uid).catch(() => undefined);
      } else if (!problem.status || problem.status >= 500) {
        const snapshot = await loadSnapshot(uid).catch(() => null);
        if (
          snapshot &&
          snapshot.profile.id === uid &&
          Date.now() - Date.parse(snapshot.savedAt) < 86400000
        ) {
          setProfile(snapshot.profile);
          setPeople(snapshot.beneficiaries);
          setTasks(snapshot.tasks);
          setSavedAt(snapshot.savedAt);
          setCached(true);
        }
      }
      setError(
        problem.message ||
          "Could not synchronize. Your drafts are still on this device.",
      );
    } finally {
      syncLock.current = false;
      setBusy(false);
    }
  }, [fetchSnapshot, persistDrafts, uid]);
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    async function boot() {
      try {
        const pending = await loadDrafts(uid);
        if (!active) return;
        draftRef.current = pending;
        setDrafts(pending);
        const network = await NetInfo.fetch();
        if (!active) return;
        const connected =
          network.isConnected === true && network.isInternetReachable !== false;
        setOnline(connected);
        if (connected) await sync();
        else {
          const snapshot = await loadSnapshot(uid);
          if (!active) return;
          if (
            snapshot &&
            snapshot.profile.id === uid &&
            Date.now() - Date.parse(snapshot.savedAt) < 86400000
          ) {
            setProfile(snapshot.profile);
            setPeople(snapshot.beneficiaries);
            setTasks(snapshot.tasks);
            setSavedAt(snapshot.savedAt);
            setCached(true);
          } else
            setError(
              "Connect to verify your account. Offline access expires after 24 hours.",
            );
          setBusy(false);
        }
        if (!active) return;
        unsubscribe = NetInfo.addEventListener((state) => {
          if (!active) return;
          const reachable =
            state.isConnected === true && state.isInternetReachable !== false;
          setOnline(reachable);
          if (reachable) void sync();
          else setCached(true);
        });
      } catch (failure) {
        if (active) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not open encrypted local data.",
          );
          setBusy(false);
        }
      }
    }
    void boot();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [sync, uid]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && online) void sync();
      if (
        state === "active" &&
        !online &&
        savedAt &&
        Date.now() - Date.parse(savedAt) >= 86400000
      ) {
        setProfile(null);
        setPeople([]);
        setTasks([]);
        setError("Offline access expired. Connect to verify your account.");
      }
    });
    return () => subscription.remove();
  }, [online, savedAt, sync]);
  useEffect(() => {
    if (!cached || !savedAt) return;
    const timer = setTimeout(
      () => {
        setProfile(null);
        setPeople([]);
        setTasks([]);
        setError("Offline access expired. Connect to verify your account.");
      },
      Math.max(0, Date.parse(savedAt) + 86400000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [cached, savedAt]);
  useEffect(
    () =>
      foregroundNotifications(Boolean(profile) && preferences.push_reminders),
    [profile, preferences.push_reminders],
  );
  async function queue(
    path: Draft["path"],
    method: Draft["method"],
    body: Record<string, unknown>,
  ) {
    if (cached && Date.now() - Date.parse(savedAt) >= 86400000) {
      throw new Error(
        "Offline access expired. Reconnect before creating more drafts.",
      );
    }
    if (syncLock.current || mutationsLock.current)
      throw new Error("Synchronization is in progress. Try again in a moment.");
    mutationsLock.current = true;
    try {
      const draft: Draft = {
        id: Crypto.randomUUID(),
        path,
        method,
        body,
        created: new Date().toISOString(),
      };
      await persistDrafts([...draftRef.current, draft]);
      setNotice(
        "Confirmed locally and encrypted. Not a server record until synchronized.",
      );
    } finally {
      mutationsLock.current = false;
    }
    if (online) await sync();
  }
  async function saveRecord(fields: RecordFields) {
    if (!form) return;
    const operationId = Crypto.randomUUID();
    if (form.mode === "visit") {
      await queue("/visits", "POST", {
        idempotency_key: operationId,
        beneficiary_id: fields.beneficiary_id,
        date: fields.date,
        programme: fields.programme,
        notes: fields.notes,
      });
    } else {
      await queue("/tasks", "POST", {
        idempotency_key: operationId,
        beneficiary_id: fields.beneficiary_id,
        due_date: fields.date,
        title: fields.title,
      });
    }
    setForm(null);
    if (
      fields.programme === "newborn" &&
      form.mode === "visit" &&
      !draftRef.current.some(
        (draft) => draft.body.idempotency_key === operationId,
      )
    ) {
      setCarePerson(fields.beneficiary_id);
      setTab("tools");
    }
  }
  async function signOutAccount() {
    if (syncLock.current || mutationsLock.current)
      throw new Error(
        "Wait for the current save to finish before signing out.",
      );
    await clearSnapshot(uid);
    await removeNotifications();
    await signOut(getAuth());
  }
  async function savePreferences(value: Preferences) {
    await api("/me/preferences", "PATCH", value);
    await fetchSnapshot();
  }
  if (!profile) {
    return (
      <View style={[styles.page, { flex: 1, justifyContent: "center" }]}>
        <Text style={styles.title}>ASHA Saathi</Text>
        {busy ? (
          <ActivityIndicator color={colors.green} />
        ) : (
          <>
            <Text accessibilityRole="alert" style={styles.body} verbatim>
              {error || "Your account must be provisioned by an administrator."}
            </Text>
            <Text style={styles.small}>
              Share this account ID with your administrator to get access:
            </Text>
            <Text selectable style={styles.body} verbatim>
              {uid}
            </Text>
            <Button label="Try again" onPress={() => void sync()} />
            <Button
              secondary
              label="Sign out"
              onPress={() =>
                void signOutAccount().catch((failure: unknown) =>
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : "Could not sign out.",
                  ),
                )
              }
            />
          </>
        )}
      </View>
    );
  }
  const canWrite = profile.role === "worker";
  const navigation: Tab[] =
    profile.role === "admin" || profile.role === "technical_admin"
      ? ["admin", "profile"]
      : profile.role === "supervisor" || profile.role === "clinical"
        ? ["home", "team", "families", "schedule", "reports", "profile"]
        : ["home", "assistant", "families", "schedule", "reports", "profile"];
  const currentTab =
    tab === "tools" ? tab : navigation.includes(tab) ? tab : navigation[0]!;
  const counts = taskCounts(tasks, indiaDate());
  const hasPending = drafts.length > 0;
  const syncLabel =
    !online || cached
      ? t("offline")
      : hasPending
        ? `${drafts.length} queued · needs sync/review`
        : t("synced");
  return (
    <LocaleProvider language={preferences.interface}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.between,
            { paddingHorizontal: 22, paddingVertical: 12 },
          ]}
        >
          <Text style={[styles.subtitle, { fontSize: 20 }]}>
            asha saathi<Text style={{ color: colors.green }}> +</Text>
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open profile and synchronization status"
            onPress={() => setTab("profile")}
            style={{ minHeight: 44, justifyContent: "center", maxWidth: "55%" }}
          >
            <Text
              style={[
                styles.small,
                { color: !online || hasPending ? colors.orange : colors.green },
              ]}
              verbatim
            >
              {busy ? "Syncing…" : syncLabel}
            </Text>
          </Pressable>
        </View>
        <ScrollView
          key={currentTab}
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={busy}
              onRefresh={() => void sync()}
              tintColor={colors.green}
            />
          }
        >
          {error ? (
            <View style={styles.notice}>
              <Text accessibilityRole="alert" style={styles.body}>
                {error}
              </Text>
              <Button
                secondary
                label={t("retry")}
                onPress={() => void sync()}
              />
            </View>
          ) : null}
          {notice ? (
            <View style={styles.notice}>
              <Text accessibilityRole="alert" style={styles.body}>
                {notice}
              </Text>
              <Button secondary label="Dismiss" onPress={() => setNotice("")} />
            </View>
          ) : null}
          {currentTab === "home" && (
            <>
              <Text style={styles.label} verbatim>
                {new Date()
                  .toLocaleDateString("en-IN", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone: "Asia/Kolkata",
                  })
                  .toUpperCase()}{" "}
                · {profile.area.toUpperCase()}
              </Text>
              <Text style={styles.title} verbatim>
                Namaste, {profile.name.split(" ")[0]}.
              </Text>
              <View style={styles.hero}>
                <Text style={styles.heroTitle} verbatim>
                  {t("greeting")}
                </Text>
                <Text style={[styles.body, { color: "#DCEBD9" }]} verbatim>
                  {profile.role === "worker"
                    ? "Your everyday companion for community care."
                    : "A clearer picture of your team's work."}
                </Text>
                <Button
                  secondary
                  label={canWrite ? t("speak") : "See where help is needed"}
                  onPress={() => setTab(canWrite ? "assistant" : "team")}
                />
              </View>
              <View style={styles.row}>
                <View style={styles.stat}>
                  <Text style={styles.statValue} verbatim>
                    {counts.today}
                  </Text>
                  <Text style={styles.label} verbatim>
                    {t("today")}
                  </Text>
                </View>
                <View style={styles.stat}>
                  <Text
                    style={[styles.statValue, { color: colors.orange }]}
                    verbatim
                  >
                    {counts.overdue}
                  </Text>
                  <Text style={styles.label} verbatim>
                    {t("overdue")}
                  </Text>
                </View>
              </View>
              {canWrite && (
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t("record")}
                      onPress={() => setForm({ mode: "visit" })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      secondary
                      label={t("followup")}
                      onPress={() => setForm({ mode: "task" })}
                    />
                  </View>
                </View>
              )}
              <Button
                secondary
                label="More tools · care plans, guidance, referrals & review"
                onPress={() => setTab("tools")}
              />
              {!preferences.tutorial_complete && (
                <Card>
                  <Text style={styles.subtitle}>
                    Three steps, one accurate record.
                  </Text>
                  <Text style={styles.body}>
                    1. Dictate or type what happened.{"\n"}2. Choose the exact
                    household and check every field.{"\n"}3. Confirm, then sync.
                    Reports count server-confirmed records only.
                  </Text>
                  <Text style={styles.small}>
                    Clinical advice and automatic medical schedules are disabled
                    until approved guidance and rules are available.
                  </Text>
                  <Button
                    secondary
                    label="Understood"
                    disabled={!online}
                    onPress={() =>
                      void savePreferences({
                        ...preferences,
                        tutorial_complete: true,
                      }).catch((failure: unknown) =>
                        setError(
                          failure instanceof Error
                            ? failure.message
                            : "Could not save.",
                        ),
                      )
                    }
                  />
                </Card>
              )}
              <View style={styles.between}>
                <Text style={styles.subtitle}>Next on your route</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setTab("schedule")}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={styles.small}>See all →</Text>
                </Pressable>
              </View>
              {tasks
                .filter((task) => task.status === "pending")
                .slice(0, 3)
                .map((task) => {
                  const person = people.find(
                    (p) => p.id === task.beneficiary_id,
                  );
                  return (
                    <Card key={task.id}>
                      <Text style={styles.label} verbatim>
                        {task.due_date < indiaDate()
                          ? "OVERDUE"
                          : task.due_date === indiaDate()
                            ? "TODAY"
                            : task.due_date}{" "}
                        · {person?.household}
                      </Text>
                      <Text style={styles.subtitle} verbatim>
                        {person?.name ?? "Assigned beneficiary"}
                      </Text>
                      <Text style={styles.body} verbatim>
                        {task.title}
                      </Text>
                    </Card>
                  );
                })}
              {!counts.pending && (
                <Card>
                  <Text style={styles.body} verbatim>
                    {t("noTasks")}
                  </Text>
                </Card>
              )}
              {people.some((p) => p.fictional) && (
                <Text style={styles.small} verbatim>
                  {t("demo")} · demonstration records are labeled in Families.
                </Text>
              )}
              {savedAt && (
                <Text style={styles.small} verbatim>
                  Last retrieved {new Date(savedAt).toLocaleString()} · offline
                  cache expires after 24 hours
                </Text>
              )}
            </>
          )}
          {currentTab === "assistant" && (
            <Assistant
              uid={uid}
              people={people}
              preferences={preferences}
              online={online && !cached}
              enabled={profile.external_ai_enabled}
              wisprEnabled={profile.wispr_enabled}
              aiProvider={profile.ai_provider ?? "AI service"}
              onSaved={async (beneficiaryId) => {
                await sync();
                if (
                  people.find((person) => person.id === beneficiaryId)
                    ?.programme === "newborn"
                ) {
                  setCarePerson(beneficiaryId!);
                  setTab("tools");
                }
              }}
              onReport={(report) => {
                setVoiceReport(report);
                setTab("reports");
              }}
            />
          )}
          {currentTab === "families" && (
            <Families
              people={people}
              canWrite={canWrite}
              online={online && !cached}
              onChanged={sync}
              onRecord={(person) => setForm({ mode: "visit", person })}
            />
          )}
          {currentTab === "schedule" && (
            <Schedule
              tasks={tasks}
              people={people}
              canWrite={canWrite}
              onUpdate={async (
                task,
                date,
                reason,
                complete,
                resolved = false,
              ) => {
                const pending = draftRef.current.some(
                  (draft) => draft.path === `/tasks/${task.id}`,
                );
                if (pending)
                  throw new Error(
                    "This task already has a queued change. Sync or resolve it in Profile first.",
                  );
                await queue(`/tasks/${task.id}`, "PATCH", {
                  version: task.version,
                  due_date: date,
                  reason,
                  status: resolved
                    ? "resolved"
                    : complete
                      ? "completed"
                      : "pending",
                });
              }}
            />
          )}
          {currentTab === "reports" && (
            <>
              {hasPending && (
                <View style={styles.notice}>
                  <Text style={styles.body} verbatim>
                    {drafts.length} local changes are not in reports. Sync and
                    resolve conflicts first.
                  </Text>
                  <Button
                    secondary
                    label="Review queue"
                    onPress={() => setTab("profile")}
                  />
                </View>
              )}
              <Reports
                initialReport={voiceReport}
                language={preferences.report}
                people={people}
                online={online && !cached && !hasPending}
              />
            </>
          )}
          {currentTab === "team" && (
            <Team
              online={online && !cached}
              onFamilies={() => setTab("families")}
            />
          )}
          {currentTab === "admin" &&
            (profile.role === "admin" ? (
              <>
                <Admin online={online && !cached} />
                <Button
                  label="Operations & notifications"
                  onPress={() => setTab("tools")}
                />
              </>
            ) : (
              <WorkflowHub
                profile={profile}
                people={people}
                online={online && !cached}
                onChanged={sync}
              />
            ))}
          {currentTab === "tools" && (
            <WorkflowHub
              initialBeneficiary={carePerson || undefined}
              profile={profile}
              people={people}
              online={online && !cached}
              onChanged={sync}
            />
          )}
          {currentTab === "profile" && (
            <Profile
              profile={profile}
              tasks={tasks}
              preferences={preferences}
              drafts={drafts}
              online={online && !cached}
              onPreferences={savePreferences}
              onSync={sync}
              onSignOut={signOutAccount}
              onDiscard={async (id) => {
                if (syncLock.current || mutationsLock.current)
                  throw new Error("Wait for synchronization to finish.");
                await persistDrafts(
                  draftRef.current.filter((draft) => draft.id !== id),
                );
              }}
            />
          )}
        </ScrollView>
        <View style={styles.tabs}>
          {navigation.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected: item === currentTab }}
              accessibilityLabel={t(item)}
              onPress={() => setTab(item)}
              style={[styles.tab, currentTab === item && styles.tabActive]}
            >
              <Text style={{ fontSize: 23, color: colors.green }} verbatim>
                {tabSymbols[item]}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.tabText,
                  currentTab === item && { color: colors.green },
                ]}
                verbatim
              >
                {t(item)}
              </Text>
            </Pressable>
          ))}
        </View>
        {form && (
          <RecordForm
            people={people}
            mode={form.mode}
            initial={{
              beneficiary_id: form.person?.id,
              programme: form.person?.programme,
            }}
            onClose={() => setForm(null)}
            onSave={saveRecord}
          />
        )}
      </KeyboardAvoidingView>
    </LocaleProvider>
  );
}

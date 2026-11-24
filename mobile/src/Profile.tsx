import { useState } from "react";
import { Alert, View } from "react-native";
import { api } from "./api";
import { languageNames } from "./i18n";
import type {
  Draft,
  Language,
  Preferences,
  Profile as UserProfile,
  Task,
} from "./types";
import { Button, Card, Chips, colors, styles, Text } from "./ui";
import { enableNotifications } from "./notifications";
export default function Profile({
  profile,
  preferences,
  drafts,
  online,
  onPreferences,
  onSync,
  onDiscard,
  onSignOut,
  tasks,
}: {
  profile: UserProfile;
  preferences: Preferences;
  drafts: Draft[];
  online: boolean;
  onPreferences: (preferences: Preferences) => Promise<void>;
  onSync: () => Promise<void>;
  onDiscard: (id: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  tasks: Task[];
}) {
  const [values, setValues] = useState(preferences);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audit, setAudit] = useState<
    {
      id: string;
      action: string;
      record_id: string;
      created_at: string;
    }[]
  >([]);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not complete action.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={styles.label}>YOUR WORKSPACE</Text>
      <Text style={styles.title}>Language & account</Text>
      <Card>
        <Text style={styles.subtitle} verbatim>
          {profile.name}
        </Text>
        <Text style={styles.body} verbatim>
          {profile.role} · {profile.area}
        </Text>
        <Text style={styles.small} verbatim>
          {profile.facility}
          {"\n"}
          {profile.district}, {profile.state}
        </Text>
        <Text style={styles.small}>
          Assignments are verified by an administrator. A language change never
          changes your state or assignment.
        </Text>
      </Card>
      <Card>
        {(["interface", "speech", "response"] as const).map((setting) => (
          <View key={setting} style={{ gap: 8 }}>
            <Text style={styles.body}>
              {setting === "interface"
                ? "Interface language"
                : setting === "speech"
                  ? "Dictation / interpretation language"
                  : "Response language & playback voice"}
            </Text>
            <Chips<Language>
              values={(Object.keys(languageNames) as Language[]).map(
                (value) => ({ value, label: languageNames[value] }),
              )}
              selected={values[setting]}
              onChange={(value) => setValues({ ...values, [setting]: value })}
            />
          </View>
        ))}
        <Text style={styles.body}>Report language</Text>
        <Chips<Language>
          values={(Object.keys(languageNames) as Language[]).map((value) => ({
            value,
            label: languageNames[value],
          }))}
          selected={values.report}
          onChange={(value) => setValues({ ...values, report: value })}
        />
        <Text style={styles.small}>
          Wispr handles speech input. Device playback uses the selected voice.
          Approved guidance is provided in your selected language.
        </Text>
        <Button
          label="Save language preferences"
          disabled={!online}
          busy={busy}
          onPress={() => void run(() => onPreferences(values))}
        />
      </Card>
      <Card>
        <Text style={styles.subtitle} verbatim>
          Encrypted draft queue · {drafts.length}
        </Text>
        <Text style={styles.small}>
          Only synchronized changes count in reports. Conflicts are kept here,
          never silently overwritten. Compare with the refreshed server record
          before discarding and re-entering a conflicting change.
        </Text>
        <Button
          label="Sync now"
          disabled={!online}
          busy={busy}
          onPress={() => void run(onSync)}
        />
        {drafts.map((draft) => (
          <View key={draft.id} style={{ gap: 8 }}>
            <Text style={styles.body} verbatim>
              {draft.method} {draft.path}
            </Text>
            <Text style={styles.small} verbatim>
              {draft.created}
            </Text>
            <Text selectable style={styles.small} verbatim>
              {JSON.stringify(draft.body, null, 2)}
            </Text>
            {draft.error && (
              <Text style={{ color: colors.orange }} verbatim>
                {draft.error}
              </Text>
            )}
            <Button
              secondary
              label="Discard this local change"
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Discard local change?",
                  "This permanently removes only this device's queued change. It does not undo a change already accepted by the server.",
                  [
                    { text: "Keep", style: "cancel" },
                    {
                      text: "Discard",
                      style: "destructive",
                      onPress: () => void run(() => onDiscard(draft.id)),
                    },
                  ],
                )
              }
            />
          </View>
        ))}
      </Card>
      <Card>
        <Text style={styles.subtitle}>Reminder preferences</Text>
        <Button
          secondary
          label={
            values.push_reminders
              ? "Device reminders: enabled"
              : "Device reminders: disabled"
          }
          onPress={() =>
            setValues({ ...values, push_reminders: !values.push_reminders })
          }
        />
        <Button
          secondary
          label={
            values.sms_reminders
              ? "SMS reminders: opted in"
              : "SMS reminders: not opted in"
          }
          onPress={() =>
            setValues({ ...values, sms_reminders: !values.sms_reminders })
          }
        />
        <Text style={styles.small}>
          SMS requires configured Twilio service and may incur charges.
          Notifications never include patient names or clinical details.
        </Text>
        <Button
          label="Enable notifications on this device"
          busy={busy}
          disabled={!online}
          onPress={() =>
            void run(() =>
              enableNotifications(values.push_reminders ? tasks : []),
            )
          }
        />
        <Button
          label="Save reminder preferences"
          busy={busy}
          disabled={!online}
          onPress={() => void run(() => onPreferences(values))}
        />
      </Card>
      {online && !["admin", "technical_admin"].includes(profile.role) && (
        <Card>
          <Text style={styles.subtitle}>Activity history</Text>
          <Button
            secondary
            label="Load recent audit events"
            busy={busy}
            onPress={() => void run(async () => setAudit(await api("/audit")))}
          />
          {audit.map((entry) => (
            <View key={entry.id}>
              <Text style={styles.body} verbatim>
                {entry.action.replaceAll("_", " ")}
              </Text>
              <Text selectable style={styles.small} verbatim>
                {entry.created_at} · {entry.record_id}
              </Text>
            </View>
          ))}
        </Card>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      ) : null}
      <Button
        secondary
        label="Sign out"
        disabled={busy}
        onPress={() =>
          Alert.alert(
            "Sign out?",
            drafts.length
              ? "Unsynced drafts remain encrypted and tied to this account. Sign in with the same account to recover them. The cached schedule is cleared."
              : "The encrypted cached schedule will be cleared. Saved voice notes remain tied to this account.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Sign out", onPress: () => void run(onSignOut) },
            ],
          )
        }
      />
    </>
  );
}

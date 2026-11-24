import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type ConfirmationResult,
} from "firebase/auth";
import { auth, configured, persistenceReady, request } from "./auth";

type Profile = {
  id: string;
  name: string;
  role: string;
  state: string;
  district: string;
  area: string;
};
type Row = Record<string, unknown> & { id: string };
type Policy = Row & {
  kind: string;
  title: Record<string, string>;
  status: string;
  version: number;
  source_url: string;
};
type Report = Row & {
  owner_id: string;
  version: number;
  status: string;
  revision: number;
};
const careRoles = ["worker", "supervisor", "clinical"];

function Card({ children }: { children: ReactNode }) {
  return <section className="card">{children}</section>;
}
function Field({
  label,
  value,
  set,
  type = "text",
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  type?: string;
}) {
  return (
    <label>
      {label}
      <input type={type} value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );
}

export default function App() {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (user) => setUid(user?.uid ?? null));
  }, []);
  if (!configured)
    return (
      <main className="welcome">
        <h1>ASHA Saathi</h1>
        <Card>
          <h2>Configure the programme console</h2>
          <p>
            Copy web/.env.example to web/.env, add your Firebase web
            configuration and API URL, then restart Vite. Only public Firebase
            client configuration belongs here; service-account, Wispr and AI
            provider keys stay on the backend.
          </p>
        </Card>
      </main>
    );
  if (uid === undefined)
    return <main className="welcome">Opening secure session…</main>;
  return uid ? <Portal key={uid} uid={uid} /> : <Login />;
}

function Login() {
  const [phone, setPhone] = useState("+91");
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(
    null,
  );
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const verifier = useRef<RecaptchaVerifier | null>(null);
  useEffect(() => () => verifier.current?.clear(), []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await persistenceReady;
      if (!auth) throw new Error("Firebase is not configured.");
      if (confirmation) await confirmation.confirm(code);
      else {
        if (!consent)
          throw new Error("Accept the phone authentication notice.");
        if (!/^\+[1-9]\d{7,14}$/.test(phone))
          throw new Error("Enter an international-format mobile number.");
        verifier.current ??= new RecaptchaVerifier(auth, "recaptcha", {
          size: "normal",
        });
        setConfirmation(
          await signInWithPhoneNumber(auth, phone, verifier.current),
        );
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="welcome">
      <span className="eyebrow">A COMPANION FOR COMMUNITY CARE</span>
      <h1>
        ASHA Saathi<span> +</span>
      </h1>
      <p className="lead">
        Support workers. Review records. Keep care coordinated.
      </p>
      <Card>
        <h2>Programme console</h2>
        <form onSubmit={(e) => void submit(e)}>
          {confirmation ? (
            <Field label="SMS verification code" value={code} set={setCode} />
          ) : (
            <>
              <Field
                label="Mobile number"
                value={phone}
                set={setPhone}
                type="tel"
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I accept Firebase/Google phone processing for authentication and
                abuse prevention. SMS charges may apply.
              </label>
              <div id="recaptcha" />
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy}>
            {busy
              ? "Working…"
              : confirmation
                ? "Verify and sign in"
                : "Send SMS code"}
          </button>
        </form>
        <p className="muted">
          Only provisioned, authorized accounts can access records. Browser
          sessions do not cache patient records for offline use.
        </p>
      </Card>
    </main>
  );
}

function Portal({ uid }: { uid: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState("dashboard");
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [note, setNote] = useState("");
  const [detail, setDetail] = useState<unknown>(null);
  const [selected, setSelected] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [supervisorId, setSupervisorId] = useState("");
  const [newUid, setNewUid] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("worker");
  const [newState, setNewState] = useState("Karnataka");
  const [newDistrict, setNewDistrict] = useState("Mysuru");
  const [newArea, setNewArea] = useState("");
  const [facility, setFacility] = useState("");
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState(new Date().toISOString().slice(0, 10));
  const [language, setLanguage] = useState("en");
  const [policyText, setPolicyText] = useState(
    JSON.stringify(
      {
        kind: "schedule",
        state: "Karnataka",
        key: "routine-hbnc",
        version: 1,
        title: {
          en: "Routine HBNC follow-up",
          hi: "नवजात घर भेंट",
          kn: "ನವಜಾತ ಶಿಶು ಭೇಟಿ",
        },
        content: {
          delivery_offsets: {
            home: [0, 3, 7, 14, 21, 28, 42],
            institutional: [3, 7, 14, 21, 28, 42],
          },
        },
        source_url:
          "https://nhm.gov.in/index4.php?lang=1&level=0&linkid=491&lid=760",
        effective_from: "2020-01-01",
      },
      null,
      2,
    ),
  );
  const routes: Record<string, string> = {
    dashboard: "/supervisor/summary",
    families: "/beneficiaries",
    referrals: "/referrals",
    reports: "/report-records",
    evidence: "/evidence",
    support: "/support",
    policies: "/policies",
    users: "/admin/users",
    operations: "/operations",
    notifications: "/notifications",
  };
  useEffect(() => {
    let active = true;
    request<Profile>("/me")
      .then(async (me) => {
        if (!active || me.id !== uid) return;
        setProfile(me);
        setNewState(me.state);
        setNewDistrict(me.district);
        if (me.role === "admin") setTab("users");
        else if (me.role === "technical_admin") setTab("operations");
        else if (me.role === "worker") setTab("families");
        if (careRoles.includes(me.role)) {
          const records = await request<Row[]>("/beneficiaries");
          if (active) setPeople(records);
        }
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Account verification failed.",
          );
      });
    return () => {
      active = false;
    };
  }, [uid]);
  useEffect(() => {
    if (!profile) return;
    let active = true;
    request<Row[] | Row>(routes[tab]!)
      .then((data) => {
        if (active) {
          setRows(Array.isArray(data) ? data : [data]);
          setError("");
        }
      })
      .catch((failure: unknown) => {
        if (active) {
          setRows([]);
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load records.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [profile, tab, version]);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setVersion((v) => v + 1);
      setMessage("Updated.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }
  async function downloadFile(path: string, filename: string) {
    const blob = await request<Blob>(path);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function download(reportId: string) {
    await downloadFile(
      `/report-records/${reportId}/pdf`,
      `asha-saathi-${reportId}.pdf`,
    );
  }
  const reviewer =
    profile?.role === "supervisor" || profile?.role === "clinical";
  const admin = profile?.role === "admin";
  const clinical = profile?.role === "clinical";
  const tabs = admin
    ? ["users", "policies", "operations", "notifications"]
    : profile?.role === "technical_admin"
      ? ["operations", "notifications"]
      : [
          "dashboard",
          "families",
          "referrals",
          "reports",
          "evidence",
          "support",
          "policies",
          "notifications",
        ].filter((t) => profile?.role !== "worker" || t !== "dashboard");
  if (!profile)
    return (
      <main className="welcome">
        <h1>Verify your account</h1>
        <p role="alert">{error || "Loading…"}</p>
        <p className="muted">
          After phone verification, an administrator must provision this UID:{" "}
          <code>{uid}</code>.
        </p>
        <button onClick={() => window.location.reload()}>Retry</button>
        <button onClick={() => void signOut(auth!)}>Sign out</button>
      </main>
    );
  return (
    <div className="shell">
      <aside>
        <h2>
          asha saathi <span>+</span>
        </h2>
        <p className="muted">
          {profile.name}
          <br />
          {profile.role} · {profile.state}
        </p>
        <nav>
          {tabs.map((value) => (
            <button
              className={tab === value ? "active" : "quiet"}
              key={value}
              onClick={() => {
                setTab(value);
                setRows([]);
                setDetail(null);
                setNote("");
                setError("");
                setMessage("");
              }}
            >
              {value === "dashboard"
                ? "Where help is needed"
                : value.replace(/^\w/, (c) => c.toUpperCase())}
            </button>
          ))}
        </nav>
        <button
          className="quiet"
          disabled={busy}
          onClick={() => void signOut(auth!)}
        >
          Sign out
        </button>
        <p className="muted disclaimer">
          Independent fieldwork software. Not a government-endorsed service.
        </p>
      </aside>
      <main>
        <header>
          <div>
            <span className="eyebrow">
              {profile.district} · {profile.area}
            </span>
            <h1>
              {tab === "dashboard"
                ? "Where is help needed?"
                : tab.replace(/^\w/, (c) => c.toUpperCase())}
            </h1>
          </div>
          <button
            className="quiet"
            disabled={busy}
            onClick={() => setVersion((v) => v + 1)}
          >
            Refresh
          </button>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="success">
            {message}
          </p>
        )}
        {tab === "dashboard" && (
          <>
            <p>
              Support intelligence, not performance rankings. Only assigned
              workers are visible.
            </p>
            <div className="grid">
              {rows.map((person) => (
                <Card key={person.id}>
                  <h2>{String(person.name)}</h2>
                  <p>{String(person.area)}</p>
                  <div className="metrics">
                    <div>
                      <strong>{String(person.visits_this_week)}</strong>
                      <small>confirmed visits this week</small>
                    </div>
                    <div>
                      <strong>{String(person.overdue)}</strong>
                      <small>overdue follow-ups</small>
                    </div>
                  </div>
                  <p>
                    {String(person.open_referrals)} open referrals ·{" "}
                    {String(person.open_support)} support requests ·{" "}
                    {String(person.reports_to_review)} reports awaiting review
                  </p>
                  <p className="muted">
                    Queued changes:{" "}
                    {String(person.queued_changes ?? "not reported")} ·{" "}
                    {String(person.sync_issue)}
                    <br />
                    Last sync: {String(person.last_sync ?? "not reported")}
                  </p>
                  <button
                    className="quiet"
                    onClick={() => {
                      setWorkerId(person.id);
                      setTab("support");
                    }}
                  >
                    Offer support
                  </button>
                </Card>
              ))}
            </div>
          </>
        )}
        {tab === "families" && (
          <div className="grid">
            {rows.map((person) => (
              <Card key={person.id}>
                <h2>{String(person.name)}</h2>
                <p>
                  {String(person.household)} · {String(person.village)}
                </p>
                <p className="muted">
                  {String(person.programme)}
                  {person.fictional ? " · FICTIONAL" : ""}
                </p>
                <button
                  onClick={() =>
                    void run(async () =>
                      setDetail(
                        await request(`/beneficiaries/${person.id}/history`),
                      ),
                    )
                  }
                >
                  Visit history
                </button>
                {person.programme === "newborn" && (
                  <>
                    <button
                      className="quiet"
                      onClick={() =>
                        void run(async () =>
                          setDetail(
                            await request(
                              `/beneficiaries/${person.id}/care-plan`,
                            ),
                          ),
                        )
                      }
                    >
                      Approved care plan
                    </button>
                    {clinical && (
                      <>
                        <Field
                          label="Clinical review note"
                          value={note}
                          set={setNote}
                        />
                        <button
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              request(
                                `/beneficiaries/${person.id}/care-review?routine=true`,
                                "POST",
                                { note },
                              ),
                            )
                          }
                        >
                          Approve routine-care eligibility
                        </button>
                        <button
                          className="quiet"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              request(
                                `/beneficiaries/${person.id}/care-review?routine=false`,
                                "POST",
                                { note },
                              ),
                            )
                          }
                        >
                          Requires individual clinical plan
                        </button>
                      </>
                    )}
                  </>
                )}
              </Card>
            ))}
          </div>
        )}
        {tab === "referrals" && (
          <div className="grid">
            {rows.map((referral) => (
              <Card key={referral.id}>
                <h2>{String(referral.facility)}</h2>
                <p>
                  {String(referral.date)} · {String(referral.status)}
                </p>
                <p>{String(referral.reason)}</p>
                <p>{String(referral.clinical_note)}</p>
                {clinical && referral.status !== "completed" && (
                  <>
                    <Field label="Clinical update" value={note} set={setNote} />
                    <button
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          request(`/referrals/${referral.id}`, "PATCH", {
                            version: referral.version,
                            status:
                              referral.status === "sent"
                                ? "acknowledged"
                                : "completed",
                            note,
                          }),
                        )
                      }
                    >
                      {referral.status === "sent" ? "Acknowledge" : "Complete"}{" "}
                      referral
                    </button>
                  </>
                )}
              </Card>
            ))}
          </div>
        )}
        {tab === "reports" && (
          <>
            <Card>
              <h2>Generate an immutable report revision</h2>
              <div className="formrow">
                <Field label="From" value={start} set={setStart} type="date" />
                <Field label="Through" value={end} set={setEnd} type="date" />
                <label>
                  Report language
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी</option>
                    <option value="kn">ಕನ್ನಡ</option>
                  </select>
                </label>
              </div>
              <button
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    request("/report-records", "POST", {
                      idempotency_key: crypto.randomUUID(),
                      start,
                      end,
                      language,
                    }),
                  )
                }
              >
                Generate revision
              </button>
              <button
                className="quiet"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    request("/report-jobs", "POST", {
                      idempotency_key: crypto.randomUUID(),
                      start,
                      end,
                      language,
                    }),
                  )
                }
              >
                Queue background generation
              </button>
            </Card>
            <div className="grid">
              {(rows as Report[]).map((report) => (
                <Card key={report.id}>
                  <h2>
                    {String(report.start)} – {String(report.end)}
                  </h2>
                  <p>
                    Revision {report.revision} · {report.status} ·{" "}
                    {String(report.language)}
                  </p>
                  <p>{String(report.review_note)}</p>
                  <button
                    className="quiet"
                    disabled={busy}
                    onClick={() =>
                      void run(async () =>
                        setDetail(
                          await request(`/report-records/${report.id}`),
                        ),
                      )
                    }
                  >
                    Trace source records
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void run(() => download(report.id))}
                  >
                    Download this revision
                  </button>
                  {profile.role === "worker" && report.status === "draft" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          request(`/report-records/${report.id}`, "PATCH", {
                            version: report.version,
                            status: "submitted",
                          }),
                        )
                      }
                    >
                      Submit report
                    </button>
                  )}
                  {reviewer &&
                    report.owner_id !== profile.id &&
                    report.status === "submitted" && (
                      <>
                        <Field
                          label="Review explanation"
                          value={note}
                          set={setNote}
                        />
                        <button
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              request(`/report-records/${report.id}`, "PATCH", {
                                version: report.version,
                                status: "approved",
                                note,
                              }),
                            )
                          }
                        >
                          Approve
                        </button>
                        <button
                          className="quiet"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              request(`/report-records/${report.id}`, "PATCH", {
                                version: report.version,
                                status: "needs_correction",
                                note,
                              }),
                            )
                          }
                        >
                          Request correction
                        </button>
                      </>
                    )}
                </Card>
              ))}
            </div>
          </>
        )}
        {tab === "evidence" && (
          <>
            <button
              disabled={busy}
              onClick={() =>
                void run(() =>
                  downloadFile("/evidence/export", "activity-evidence.csv"),
                )
              }
            >
              Export activity evidence CSV
            </button>
            <p>
              Internal evidence review only. Potential amounts depend on
              configured eligibility conditions; no official payment status is
              implied.
            </p>
            <div className="grid">
              {rows.map((item) => (
                <Card key={item.id}>
                  <h2>{String(item.status).replaceAll("_", " ")}</h2>
                  <p className="muted">Source visit {String(item.visit_id)}</p>
                  <p>
                    {item.amount_paise == null
                      ? "Eligibility / amount not configured"
                      : `Potential configured amount ₹${Number(item.amount_paise) / 100}`}
                  </p>
                  <p>{String(item.review_note)}</p>
                  {profile.role === "worker" &&
                    ["draft", "needs_correction"].includes(
                      String(item.status),
                    ) && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            request(`/evidence/${item.id}`, "PATCH", {
                              version: item.version,
                              status: "submitted",
                            }),
                          )
                        }
                      >
                        Submit evidence
                      </button>
                    )}
                  {reviewer && item.status === "submitted" && (
                    <>
                      <Field
                        label="Evidence review note"
                        value={note}
                        set={setNote}
                      />
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            request(`/evidence/${item.id}`, "PATCH", {
                              version: item.version,
                              status: "verified",
                              note,
                            }),
                          )
                        }
                      >
                        Verify evidence
                      </button>
                      <button
                        className="quiet"
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            request(`/evidence/${item.id}`, "PATCH", {
                              version: item.version,
                              status: "needs_correction",
                              note,
                            }),
                          )
                        }
                      >
                        Request correction
                      </button>
                    </>
                  )}
                </Card>
              ))}
            </div>
          </>
        )}
        {tab === "support" && (
          <>
            <Card>
              <h2>Offer support / request a correction</h2>
              <label>
                Assigned worker
                <select
                  value={workerId}
                  onChange={(e) => setWorkerId(e.target.value)}
                >
                  <option value="">Choose worker</option>
                  {[...new Set(people.map((p) => String(p.worker_id)))].map(
                    (id) => (
                      <option key={id}>{id}</option>
                    ),
                  )}
                </select>
              </label>
              <Field
                label="Source visit ID (optional)"
                value={selected}
                set={setSelected}
              />
              <Field label="Support message" value={note} set={setNote} />
              <button
                disabled={busy || !workerId}
                onClick={() =>
                  void run(() =>
                    request("/support", "POST", {
                      worker_id: workerId,
                      record_id: selected || null,
                      message: note,
                    }),
                  )
                }
              >
                Send request
              </button>
            </Card>
            <div className="grid">
              {rows.map((item) => (
                <Card key={item.id}>
                  <h2>{String(item.status)}</h2>
                  <p>{String(item.message)}</p>
                  <p>{String(item.response)}</p>
                  {item.status === "open" && (
                    <>
                      <Field label="Response" value={note} set={setNote} />
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run(() =>
                            request(`/support/${item.id}`, "PATCH", {
                              response: note,
                              resolved: true,
                            }),
                          )
                        }
                      >
                        Reply & resolve
                      </button>
                    </>
                  )}
                </Card>
              ))}
            </div>
          </>
        )}
        {tab === "policies" && (
          <>
            {admin && (
              <Card>
                <h2>Create a new policy version</h2>
                <p>
                  Use kind schedule, guidance, incentive, or report_template.
                  Clinical policies require an assigned clinical reviewer;
                  content is immutable after approval. Guidance requires
                  reviewed texts in en/hi/kn. Incentive policies must document
                  all eligibility conditions.
                </p>
                <label>
                  Versioned policy JSON
                  <textarea
                    rows={18}
                    value={policyText}
                    onChange={(e) => setPolicyText(e.target.value)}
                    spellCheck={false}
                  />
                </label>
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      request(
                        "/admin/policies",
                        "POST",
                        JSON.parse(policyText),
                      ),
                    )
                  }
                >
                  Create draft version
                </button>
              </Card>
            )}
            <div className="grid">
              {(rows as Policy[]).map((policy) => (
                <Card key={policy.id}>
                  <h2>{policy.title.en}</h2>
                  <p>
                    {policy.kind} · version {policy.version} · {policy.status}
                  </p>
                  <a
                    href={policy.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Read source guidance
                  </a>
                  <button className="quiet" onClick={() => setDetail(policy)}>
                    Inspect content and translations
                  </button>
                  {policy.status === "draft" &&
                    ((clinical &&
                      ["schedule", "guidance"].includes(policy.kind)) ||
                      (admin &&
                        !["schedule", "guidance"].includes(policy.kind))) && (
                      <>
                        <Field
                          label="Review / approval explanation"
                          value={note}
                          set={setNote}
                        />
                        <button
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              request(
                                `/policies/${policy.id}/approve`,
                                "POST",
                                { note },
                              ),
                            )
                          }
                        >
                          Approve this version
                        </button>
                      </>
                    )}
                  {policy.status === "approved" &&
                    ((clinical &&
                      ["schedule", "guidance"].includes(policy.kind)) ||
                      (admin &&
                        !["schedule", "guidance"].includes(policy.kind))) && (
                      <>
                        <Field
                          label="Retirement reason"
                          value={note}
                          set={setNote}
                        />
                        <button
                          className="quiet"
                          disabled={busy || note.trim().length < 10}
                          onClick={() =>
                            void run(() =>
                              request(`/policies/${policy.id}/retire`, "POST", {
                                note,
                              }),
                            )
                          }
                        >
                          Retire this version (keep existing records)
                        </button>
                      </>
                    )}
                </Card>
              ))}
            </div>
          </>
        )}
        {tab === "users" && (
          <>
            <Card>
              <h2>Provision a verified Firebase phone identity</h2>
              <p>
                Copy the verified UID from Firebase Authentication. This does
                not create or bypass phone verification.
              </p>
              <div className="formrow">
                <Field label="Firebase UID" value={newUid} set={setNewUid} />
                <Field label="Name" value={newName} set={setNewName} />
                <label>
                  Role
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                  >
                    <option value="worker">ASHA worker</option>
                    <option value="supervisor">Facilitator</option>
                    <option value="clinical">ANM / clinical staff</option>
                  </select>
                </label>
                <Field label="State" value={newState} set={setNewState} />
                <Field
                  label="District"
                  value={newDistrict}
                  set={setNewDistrict}
                />
                <Field label="Area" value={newArea} set={setNewArea} />
                <Field label="Facility" value={facility} set={setFacility} />
              </div>
              <button
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    request("/admin/users", "POST", {
                      uid: newUid,
                      name: newName,
                      role: newRole,
                      state: newState,
                      district: newDistrict,
                      area: newArea,
                      facility,
                    }),
                  )
                }
              >
                Provision account
              </button>
            </Card>
            <Card>
              <h2>Assign a worker to a facilitator / clinician</h2>
              <div className="formrow">
                <label>
                  Reviewer
                  <select
                    value={supervisorId}
                    onChange={(e) => setSupervisorId(e.target.value)}
                  >
                    <option value="">Choose reviewer</option>
                    {rows
                      .filter((r) =>
                        ["supervisor", "clinical"].includes(String(r.role)),
                      )
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {String(r.name)} · {String(r.role)}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Worker
                  <select
                    value={workerId}
                    onChange={(e) => setWorkerId(e.target.value)}
                  >
                    <option value="">Choose worker</option>
                    {rows
                      .filter((r) => r.role === "worker")
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {String(r.name)} · {String(r.area)}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <button
                disabled={busy || !workerId || !supervisorId}
                onClick={() =>
                  void run(() =>
                    request("/admin/assignments", "POST", {
                      supervisor_id: supervisorId,
                      worker_id: workerId,
                    }),
                  )
                }
              >
                Assign
              </button>
              <button
                className="quiet"
                disabled={busy || !workerId || !supervisorId}
                onClick={() =>
                  void run(() =>
                    request(
                      `/admin/assignments?supervisor_id=${encodeURIComponent(supervisorId)}&worker_id=${encodeURIComponent(workerId)}`,
                      "DELETE",
                    ),
                  )
                }
              >
                Remove assignment
              </button>
            </Card>
            <div className="grid">
              {rows.map((person) => (
                <Card key={person.id}>
                  <h2>{String(person.name)}</h2>
                  <p>
                    {String(person.role)} · {String(person.area)}
                  </p>
                  <code>{person.id}</code>
                  {person.id !== profile.id && (
                    <button
                      className="quiet"
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          request(
                            `/admin/users/${person.id}?active=${!person.active}`,
                            "PATCH",
                          ),
                        )
                      }
                    >
                      {person.active
                        ? "Deactivate account"
                        : "Reactivate account"}
                    </button>
                  )}
                </Card>
              ))}
            </div>
          </>
        )}
        {tab === "operations" && (
          <Card>
            <h2>Background processing</h2>
            <p>
              Only operational metadata is exposed; patient records and job
              payloads are not shown. Start the persistent worker process to
              deliver reminders and generate queued reports.
            </p>
            <pre>{JSON.stringify(rows, null, 2)}</pre>
            <Field label="Failed job ID" value={selected} set={setSelected} />
            <button
              disabled={busy || !selected}
              onClick={() =>
                void run(() =>
                  request(`/operations/jobs/${selected}/retry`, "POST"),
                )
              }
            >
              Retry failed job after fixing configuration
            </button>
          </Card>
        )}
        {tab === "notifications" && (
          <div className="grid">
            {rows.map((item) => (
              <Card key={item.id}>
                <h2>{String(item.title)}</h2>
                <p>{String(item.message)}</p>
                <p className="muted">{String(item.created_at)}</p>
                {!item.read && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        request(`/notifications/${item.id}`, "PATCH"),
                      )
                    }
                  >
                    Mark read
                  </button>
                )}
              </Card>
            ))}
          </div>
        )}
        {detail != null && (
          <Card>
            <h2>Traceable record details</h2>
            <pre>{JSON.stringify(detail, null, 2)}</pre>
            <button className="quiet" onClick={() => setDetail(null)}>
              Close details
            </button>
          </Card>
        )}
      </main>
    </div>
  );
}

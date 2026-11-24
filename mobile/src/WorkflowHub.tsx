import { useEffect, useState } from "react";
import { Linking } from "react-native";
import * as Crypto from "expo-crypto";
import { api, shareDocument } from "./api";
import { indiaDate } from "./core";
import { useResource } from "./useResource";
import type { Beneficiary, Profile } from "./types";
import { Button, Card, Chips, colors, Field, styles, Text } from "./ui";
type Policy = {
  id: string;
  kind: string;
  version: number;
  status: string;
  title: Record<string, string>;
  content: {
    texts?: Record<string, string>;
  };
  source_url: string;
};
type Referral = {
  id: string;
  worker_id: string;
  beneficiary_id: string;
  facility: string;
  reason: string;
  date: string;
  status: string;
  clinical_note: string;
  version: number;
};
type Evidence = {
  id: string;
  visit_id: string;
  status: string;
  version: number;
  review_note: string;
  amount_paise: number | null;
  policy_id: string | null;
};
type StoredReport = {
  id: string;
  owner_id: string;
  start: string;
  end: string;
  language: string;
  status: string;
  version: number;
  revision: number;
  review_note: string;
};
type Notice = {
  id: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
};
type Support = {
  id: string;
  worker_id: string;
  message: string;
  response: string;
  status: string;
};
type Section =
  | "guidance"
  | "care"
  | "referrals"
  | "evidence"
  | "reviews"
  | "notifications"
  | "support"
  | "operations";
export default function WorkflowHub({
  profile,
  people,
  online,
  onChanged,
  initialBeneficiary,
}: {
  profile: Profile;
  people: Beneficiary[];
  online: boolean;
  onChanged: () => Promise<void>;
  initialBeneficiary?: string;
}) {
  const [section, setSection] = useState<Section>(
    initialBeneficiary ? "care" : "guidance",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [person, setPerson] = useState(initialBeneficiary ?? "");
  const [facility, setFacility] = useState("");
  const [reason, setReason] = useState("");
  const [reportData, setReportData] = useState<Record<string, unknown> | null>(
    null,
  );
  const [supportWorker, setSupportWorker] = useState(
    profile.role === "worker" ? profile.id : "",
  );
  const [recordId, setRecordId] = useState("");
  const paths: Record<Section, string> = {
    guidance: "/guidance",
    care: "/policies?kind=schedule",
    referrals: "/referrals",
    evidence: "/evidence",
    reviews: "/report-records",
    notifications: "/notifications",
    support: "/support",
    operations: "/operations",
  };
  const resource = useResource<unknown>(paths[section], online);
  const [plan, setPlan] = useState<{
    review: string;
    proposals: {
      policy: Policy;
      dates: string[];
    }[];
  } | null>(null);
  useEffect(() => {
    if (!initialBeneficiary || !online) return;
    let active = true;
    void api<NonNullable<typeof plan>>(
      `/beneficiaries/${initialBeneficiary}/care-plan`,
    )
      .then((value) => {
        if (active) setPlan(value);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load care plan.",
          );
      });
    return () => {
      active = false;
    };
  }, [initialBeneficiary, online]);
  const language = profile.preferences.interface ?? "en";
  const worker = profile.role === "worker";
  const clinical = profile.role === "clinical";
  const reviewer = clinical || profile.role === "supervisor";
  const administrative =
    profile.role === "admin" || profile.role === "technical_admin";
  const sections: {
    value: Section;
    label: string;
  }[] = administrative
    ? [
        { value: "operations", label: "Operations" },
        { value: "notifications", label: "Notifications" },
      ]
    : [
        { value: "guidance", label: "Approved guidance" },
        { value: "care", label: "Care plans" },
        { value: "referrals", label: "Referrals" },
        { value: "evidence", label: "Activity evidence" },
        { value: "reviews", label: "Report review" },
        { value: "notifications", label: "Notifications" },
        { value: "support", label: "Support & corrections" },
      ];
  const effectiveSection =
    administrative && !["operations", "notifications"].includes(section)
      ? "operations"
      : section;
  // A separate resource avoids requesting clinical data for infrastructure-only accounts.
  const operations = useResource<Record<string, unknown>>(
    "/operations",
    online && administrative,
  );
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      resource.refresh();
      setMessage("Updated.");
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
      <Text style={styles.label}>CONNECTED FIELDWORK</Text>
      <Text style={styles.title}>More tools</Text>
      <Chips
        values={sections}
        selected={effectiveSection}
        onChange={(value) => {
          setSection(value);
          setError("");
          setMessage("");
          setNote("");
          setReportData(null);
        }}
      />
      {!online && (
        <Text style={styles.body}>
          These connected workflows need internet. Your local visit drafts
          remain available.
        </Text>
      )}
      <Button
        secondary
        label="Refresh"
        disabled={!online || busy}
        onPress={resource.refresh}
      />
      {(error || resource.error) && (
        <Text
          accessibilityRole="alert"
          style={{ color: colors.orange }}
          verbatim
        >
          {error || resource.error}
        </Text>
      )}
      {message && (
        <Text accessibilityRole="alert" style={styles.body}>
          {message}
        </Text>
      )}
      {effectiveSection === "guidance" && (
        <>
          <Text style={styles.small}>
            Only clinician-approved, versioned guidance for your state is shown.
            This is not a diagnosis or prescribing service. Use established
            emergency pathways for urgent concerns.
          </Text>
          {(resource.value as Policy[] | undefined)?.map((policy) => (
            <Card key={policy.id}>
              <Text style={styles.subtitle} verbatim>
                {policy.title[language]}
              </Text>
              <Text style={styles.small} verbatim>
                Version {policy.version} · {policy.status}
              </Text>
              <Text style={styles.body} verbatim>
                {policy.content.texts?.[language]}
              </Text>
              <Button
                secondary
                label="Open official source"
                onPress={() => void Linking.openURL(policy.source_url)}
              />
            </Card>
          ))}
          {Array.isArray(resource.value) && !resource.value.length && (
            <Text style={styles.body}>
              No approved guidance yet. Your authorized clinician must review
              and approve the cited drafts.
            </Text>
          )}
        </>
      )}
      {effectiveSection === "care" && (
        <>
          <Card>
            <Text style={styles.body}>
              Newborn plans require date of birth, delivery setting, clinical
              routine-care review, and an approved state rule. Special-care
              babies need an individual clinician plan.
            </Text>
            <Chips
              values={people
                .filter((p) => p.programme === "newborn")
                .map((p) => ({
                  value: p.id,
                  label: `${p.name} · ${p.household}`,
                }))}
              selected={person}
              onChange={(id) => {
                setPerson(id);
                setPlan(null);
              }}
            />
            <Button
              label="Show approved follow-up proposals"
              busy={busy}
              disabled={!online || !person}
              onPress={() =>
                void run(async () => {
                  setPlan(await api(`/beneficiaries/${person}/care-plan`));
                })
              }
            />
            {clinical && (
              <>
                <Field
                  label="Clinical review note"
                  value={note}
                  onChangeText={setNote}
                  multiline
                />
                <Button
                  label="Approve for routine newborn schedule"
                  busy={busy}
                  disabled={!person || !online}
                  onPress={() =>
                    void run(() =>
                      api(
                        `/beneficiaries/${person}/care-review?routine=true`,
                        "POST",
                        { note },
                      ),
                    )
                  }
                />
                <Button
                  secondary
                  label="Requires individual clinical plan"
                  busy={busy}
                  disabled={!person || !online}
                  onPress={() =>
                    void run(() =>
                      api(
                        `/beneficiaries/${person}/care-review?routine=false`,
                        "POST",
                        { note },
                      ),
                    )
                  }
                />
              </>
            )}
          </Card>
          {plan && (
            <Text style={styles.body} verbatim>
              Clinical review: {plan.review}
            </Text>
          )}
          {plan?.proposals.map((proposal) => (
            <Card key={proposal.policy.id}>
              <Text style={styles.subtitle} verbatim>
                {proposal.policy.title[language]} · v{proposal.policy.version}
              </Text>
              <Text style={styles.body} verbatim>
                {proposal.dates.join("\n") || "All dates already scheduled."}
              </Text>
              <Button
                secondary
                label="Open schedule source"
                onPress={() => void Linking.openURL(proposal.policy.source_url)}
              />
              {worker && (
                <Button
                  label="Confirm these follow-ups"
                  busy={busy}
                  disabled={!proposal.dates.length || !online}
                  onPress={() =>
                    void run(async () => {
                      await api(`/beneficiaries/${person}/care-plan`, "POST", {
                        idempotency_key: Crypto.randomUUID(),
                        policy_id: proposal.policy.id,
                        dates: proposal.dates,
                      });
                      setPlan(await api(`/beneficiaries/${person}/care-plan`));
                      await onChanged();
                    })
                  }
                />
              )}
            </Card>
          ))}
        </>
      )}
      {effectiveSection === "referrals" && (
        <>
          {worker && (
            <Card>
              <Text style={styles.subtitle}>Record a sent referral</Text>
              <Chips
                values={people.map((p) => ({
                  value: p.id,
                  label: `${p.name} · ${p.household}`,
                }))}
                selected={person}
                onChange={setPerson}
              />
              <Field
                label="Referral facility"
                value={facility}
                onChangeText={setFacility}
                maxLength={200}
              />
              <Field
                label="Reason / referral observations"
                value={reason}
                onChangeText={setReason}
                multiline
                maxLength={4000}
              />
              <Button
                label="Confirm today's referral"
                disabled={!online || !person}
                busy={busy}
                onPress={() =>
                  void run(() =>
                    api("/referrals", "POST", {
                      idempotency_key: Crypto.randomUUID(),
                      beneficiary_id: person,
                      facility,
                      reason,
                      date: indiaDate(),
                    }),
                  )
                }
              />
            </Card>
          )}
          {(resource.value as Referral[] | undefined)?.map((referral) => (
            <Card key={referral.id}>
              <Text style={styles.subtitle} verbatim>
                {people.find((p) => p.id === referral.beneficiary_id)?.name} ·{" "}
                {referral.facility}
              </Text>
              <Text style={styles.small} verbatim>
                {referral.date} · {referral.status}
              </Text>
              <Text style={styles.body} verbatim>
                {referral.reason}
              </Text>
              {referral.clinical_note && (
                <Text style={styles.body} verbatim>
                  {referral.clinical_note}
                </Text>
              )}
              {clinical && referral.status !== "completed" && (
                <>
                  <Field
                    label="Clinical referral update"
                    value={note}
                    onChangeText={setNote}
                  />
                  <Button
                    label={
                      referral.status === "sent"
                        ? "Acknowledge referral"
                        : "Complete referral"
                    }
                    busy={busy}
                    disabled={!online}
                    onPress={() =>
                      void run(() =>
                        api(`/referrals/${referral.id}`, "PATCH", {
                          version: referral.version,
                          status:
                            referral.status === "sent"
                              ? "acknowledged"
                              : "completed",
                          note,
                        }),
                      )
                    }
                  />
                </>
              )}
            </Card>
          ))}
        </>
      )}
      {effectiveSection === "evidence" && (
        <>
          <Text style={styles.body}>
            Internal evidence review, not official payment status. Configured
            rates are potential amounts subject to all documented eligibility
            conditions.
          </Text>
          {(resource.value as Evidence[] | undefined)?.map((item) => (
            <Card key={item.id}>
              <Text style={styles.subtitle} verbatim>
                {item.status.replaceAll("_", " ")}
              </Text>
              <Text selectable style={styles.small} verbatim>
                Source visit: {item.visit_id}
              </Text>
              <Text style={styles.body} verbatim>
                {item.amount_paise === null
                  ? "Eligibility / amount not configured"
                  : `Potential configured amount: ₹${(item.amount_paise / 100).toFixed(2)}`}
              </Text>
              <Text style={styles.small} verbatim>
                Rule: {item.policy_id ?? "none"} · {item.review_note}
              </Text>
              {worker &&
                ["draft", "needs_correction"].includes(item.status) && (
                  <Button
                    label="Submit evidence for review"
                    busy={busy}
                    disabled={!online}
                    onPress={() =>
                      void run(() =>
                        api(`/evidence/${item.id}`, "PATCH", {
                          version: item.version,
                          status: "submitted",
                          note: "",
                        }),
                      )
                    }
                  />
                )}
              {reviewer && item.status === "submitted" && (
                <>
                  <Field
                    label="Evidence review note"
                    value={note}
                    onChangeText={setNote}
                  />
                  <Button
                    label="Verify internal evidence"
                    busy={busy}
                    disabled={!online}
                    onPress={() =>
                      void run(() =>
                        api(`/evidence/${item.id}`, "PATCH", {
                          version: item.version,
                          status: "verified",
                          note,
                        }),
                      )
                    }
                  />
                  <Button
                    secondary
                    label="Request evidence correction"
                    busy={busy}
                    disabled={!online}
                    onPress={() =>
                      void run(() =>
                        api(`/evidence/${item.id}`, "PATCH", {
                          version: item.version,
                          status: "needs_correction",
                          note,
                        }),
                      )
                    }
                  />
                </>
              )}
            </Card>
          ))}
        </>
      )}
      {effectiveSection === "reviews" && (
        <>
          <Text style={styles.body}>
            Each report revision retains its source snapshot. Correct visit
            records and generate a new revision when corrections are requested.
          </Text>
          {(resource.value as StoredReport[] | undefined)?.map((report) => (
            <Card key={report.id}>
              <Text style={styles.subtitle} verbatim>
                {report.start} – {report.end}
              </Text>
              <Text style={styles.small} verbatim>
                Revision {report.revision} · {report.status} · {report.language}
              </Text>
              <Text style={styles.body} verbatim>
                {report.review_note}
              </Text>
              <Button
                secondary
                label="View source snapshot"
                busy={busy}
                onPress={() =>
                  void run(async () =>
                    setReportData(await api(`/report-records/${report.id}`)),
                  )
                }
              />
              <Button
                secondary
                label="Export this revision as PDF"
                busy={busy}
                onPress={() =>
                  void run(() =>
                    shareDocument(`/report-records/${report.id}/pdf`),
                  )
                }
              />
              {worker &&
                report.owner_id === profile.id &&
                report.status === "draft" && (
                  <Button
                    label="Submit report"
                    busy={busy}
                    onPress={() =>
                      void run(() =>
                        api(`/report-records/${report.id}`, "PATCH", {
                          version: report.version,
                          status: "submitted",
                          note: "",
                        }),
                      )
                    }
                  />
                )}
              {reviewer &&
                report.owner_id !== profile.id &&
                report.status === "submitted" && (
                  <>
                    <Field
                      label="Report review note"
                      value={note}
                      onChangeText={setNote}
                    />
                    <Button
                      label="Approve report"
                      busy={busy}
                      onPress={() =>
                        void run(() =>
                          api(`/report-records/${report.id}`, "PATCH", {
                            version: report.version,
                            status: "approved",
                            note,
                          }),
                        )
                      }
                    />
                    <Button
                      secondary
                      label="Request report corrections"
                      busy={busy}
                      onPress={() =>
                        void run(() =>
                          api(`/report-records/${report.id}`, "PATCH", {
                            version: report.version,
                            status: "needs_correction",
                            note,
                          }),
                        )
                      }
                    />
                  </>
                )}
            </Card>
          ))}
          {reportData && (
            <Card>
              <Text selectable style={styles.small} verbatim>
                {JSON.stringify(reportData, null, 2)}
              </Text>
            </Card>
          )}
        </>
      )}
      {effectiveSection === "notifications" &&
        (resource.value as Notice[] | undefined)?.map((notice) => (
          <Card key={notice.id}>
            <Text style={styles.subtitle} verbatim>
              {notice.title}
            </Text>
            <Text style={styles.body} verbatim>
              {notice.message}
            </Text>
            <Text style={styles.small} verbatim>
              {notice.created_at}
            </Text>
            {!notice.read && (
              <Button
                secondary
                label="Mark as read"
                busy={busy}
                onPress={() =>
                  void run(() => api(`/notifications/${notice.id}`, "PATCH"))
                }
              />
            )}
          </Card>
        ))}
      {effectiveSection === "support" && (
        <>
          <Card>
            <Text style={styles.subtitle}>
              Ask for help / request a correction
            </Text>
            {!worker && (
              <Chips
                values={[
                  ...new Map(
                    people.map((p) => [
                      p.worker_id,
                      {
                        value: p.worker_id,
                        label: p.worker_id,
                      },
                    ]),
                  ).values(),
                ]}
                selected={supportWorker}
                onChange={setSupportWorker}
              />
            )}
            <Field
              label="Source visit ID (optional)"
              value={recordId}
              onChangeText={setRecordId}
            />
            <Field
              label="Support request or correction explanation"
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={2000}
            />
            <Button
              label="Send support request"
              busy={busy}
              disabled={!supportWorker || !online}
              onPress={() =>
                void run(() =>
                  api("/support", "POST", {
                    worker_id: supportWorker,
                    record_id: recordId || null,
                    message: reason,
                  }),
                )
              }
            />
          </Card>
          {(resource.value as Support[] | undefined)?.map((request) => (
            <Card key={request.id}>
              <Text style={styles.small} verbatim>
                {request.status} · {request.worker_id}
              </Text>
              <Text style={styles.body} verbatim>
                {request.message}
              </Text>
              <Text style={styles.body} verbatim>
                {request.response}
              </Text>
              {request.status === "open" && (
                <>
                  <Field
                    label="Support response"
                    value={note}
                    onChangeText={setNote}
                  />
                  <Button
                    label="Reply and resolve"
                    busy={busy}
                    onPress={() =>
                      void run(() =>
                        api(`/support/${request.id}`, "PATCH", {
                          response: note,
                          resolved: true,
                        }),
                      )
                    }
                  />
                </>
              )}
            </Card>
          ))}
        </>
      )}
      {effectiveSection === "operations" && (
        <Card>
          <Text style={styles.subtitle}>Delivery & background jobs</Text>
          <Text selectable style={styles.body} verbatim>
            {JSON.stringify(operations.value, null, 2)}
          </Text>
          {operations.error && (
            <Text style={styles.body} verbatim>
              {operations.error}
            </Text>
          )}
          <Text style={styles.small}>
            The persistent worker process must be running. Failed jobs can be
            retried from the web operations console after configuration is
            corrected.
          </Text>
        </Card>
      )}
    </>
  );
}

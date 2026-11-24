import { useState } from "react";
import { Alert, View } from "react-native";
import { api, sharePDF } from "./api";
import { indiaDate, validDate } from "./core";
import type { Beneficiary, Report, Language } from "./types";
import * as Crypto from "expo-crypto";
import { Button, Card, colors, Field, styles, Text } from "./ui";
export default function Reports({
  online,
  people,
  language,
  initialReport,
}: {
  online: boolean;
  people: Beneficiary[];
  language: Language;
  initialReport?: Report | null;
}) {
  const [start, setStart] = useState(
    () =>
      initialReport?.start ?? indiaDate(new Date(Date.now() - 6 * 86400000)),
  );
  const [end, setEnd] = useState(initialReport?.end ?? indiaDate());
  const [report, setReport] = useState<Report | null>(initialReport ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evidence, setEvidence] = useState(false);
  async function generate() {
    setError("");
    setBusy(true);
    setReport(null);
    try {
      if (!validDate(start) || !validDate(end) || start > end)
        throw new Error("Choose a valid date range.");
      setReport(await api<Report>(`/reports?start=${start}&end=${end}`));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not generate report.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={styles.label}>YOUR WORK, CLEARLY COUNTED</Text>
      <Text style={styles.title}>Activity reports</Text>
      <Card>
        <Field
          label="From · YYYY-MM-DD"
          value={start}
          onChangeText={(text) => {
            setStart(text);
            setReport(null);
          }}
          maxLength={10}
        />
        <Field
          label="Through · YYYY-MM-DD"
          value={end}
          onChangeText={(text) => {
            setEnd(text);
            setReport(null);
          }}
          maxLength={10}
        />
        <Button
          label="Generate draft report"
          onPress={() => void generate()}
          busy={busy}
          disabled={!online}
        />
      </Card>
      {!online && (
        <Text style={styles.body}>
          Reports need an online, synchronized record set. Sync pending drafts
          first.
        </Text>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      ) : null}
      {report && (
        <>
          <Button
            label="Save report revision for review"
            busy={busy}
            disabled={!online}
            onPress={() => {
              setBusy(true);
              void api("/report-records", "POST", {
                idempotency_key: Crypto.randomUUID(),
                start,
                end,
                language,
              })
                .then(() =>
                  Alert.alert(
                    "Report revision saved",
                    "Open More tools → Report review to submit or export this snapshot.",
                  ),
                )
                .catch((failure: unknown) =>
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : "Could not save report.",
                  ),
                )
                .finally(() => setBusy(false));
            }}
          />
          <Button
            secondary
            label="Queue report generation in background"
            busy={busy}
            disabled={!online}
            onPress={() => {
              setBusy(true);
              void api("/report-jobs", "POST", {
                idempotency_key: Crypto.randomUUID(),
                start,
                end,
                language,
              })
                .then(() =>
                  Alert.alert(
                    "Report queued",
                    "A notification will appear when the worker process has generated it.",
                  ),
                )
                .catch((failure: unknown) =>
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : "Could not queue report.",
                  ),
                )
                .finally(() => setBusy(false));
            }}
          />
          <View style={styles.hero}>
            <Text style={[styles.label, { color: colors.lime }]} verbatim>
              DRAFT · {report.start} — {report.end}
            </Text>
            <Text style={[styles.heroTitle, { fontSize: 56 }]} verbatim>
              {report.completed_visits}
            </Text>
            <Text style={[styles.body, { color: "white" }]}>
              confirmed visits, each backed by a record.
            </Text>
          </View>
          <Card>
            {Object.entries(report.programmes).map(([name, count]) => (
              <View key={name} style={styles.between}>
                <Text style={styles.body} verbatim>
                  {name}
                </Text>
                <Text style={styles.subtitle} verbatim>
                  {count}
                </Text>
              </View>
            ))}
            <View style={styles.divider} />
            <Text style={styles.small} verbatim>
              {report.overdue_tasks} currently overdue · as of{" "}
              {report.overdue_as_of}
            </Text>
            <Button
              secondary
              label={
                evidence ? "Hide source records" : "Show source visit records"
              }
              onPress={() => setEvidence(!evidence)}
            />
          </Card>
          {evidence &&
            report.visits.map((visit) => {
              const person = people.find((p) => p.id === visit.beneficiary_id);
              return (
                <Card key={visit.id}>
                  <Text style={styles.body} verbatim>
                    {person?.name} · {person?.household} · {visit.date}
                  </Text>
                  <Text style={styles.body} verbatim>
                    {visit.notes}
                  </Text>
                  <Text selectable style={styles.small} verbatim>
                    {visit.id}
                  </Text>
                </Card>
              );
            })}
          <Button
            label="Export / share English PDF"
            disabled={!online || busy}
            onPress={() => {
              Alert.alert(
                "Share carefully",
                "This draft includes activity counts and source record IDs. Share only with authorized recipients. It is regenerated from current server records.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Export",
                    onPress: () => {
                      setBusy(true);
                      void sharePDF(report.start, report.end)
                        .catch((failure: unknown) =>
                          setError(
                            failure instanceof Error
                              ? failure.message
                              : "Export failed.",
                          ),
                        )
                        .finally(() => setBusy(false));
                    },
                  },
                ],
              );
            }}
          />
        </>
      )}
      <Card>
        <Text style={styles.subtitle}>
          Activity evidence, not payment promises.
        </Text>
        <Text style={styles.body}>
          No official incentive rates, claim status or payment system are
          connected. These counts describe confirmed work only.
        </Text>
      </Card>
    </>
  );
}

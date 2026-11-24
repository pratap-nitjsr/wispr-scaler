import { useEffect, useState } from "react";
import { View } from "react-native";
import { api } from "./api";
import type { AdminUser, TeamMember } from "./types";
import { Button, Card, Chips, colors, styles, Text } from "./ui";
export function Team({
  online,
  onFamilies,
}: {
  online: boolean;
  onFamilies: () => void;
}) {
  const [people, setPeople] = useState<TeamMember[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!online) return;
    let active = true;
    api<TeamMember[]>("/supervisor/summary")
      .then((value) => {
        if (active) setPeople(value);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error ? failure.message : "Could not load team.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [online]);
  return (
    <>
      <Text style={styles.label}>SUPPORT, NOT RANKINGS</Text>
      <Text style={styles.title}>Where is help{"\n"}needed?</Text>
      <Text style={styles.body}>
        Only workers assigned to you are visible. Counts describe confirmed
        records, not worker performance.
      </Text>
      {!online && (
        <Text style={styles.body}>Connect to load your current team.</Text>
      )}
      {loading && <Text style={styles.small}>Loading assigned workers…</Text>}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      ) : null}
      {people.map((person) => (
        <Card key={person.id}>
          <Text style={styles.subtitle} verbatim>
            {person.name}
          </Text>
          <Text style={styles.small} verbatim>
            {person.area}
          </Text>
          <Text style={styles.body} verbatim>
            {person.open_referrals} open referrals · {person.open_support}{" "}
            support requests · {person.reports_to_review} reports to review
          </Text>
          <Text style={styles.small} verbatim>
            Local queue: {person.queued_changes ?? "not reported"} ·{" "}
            {person.sync_issue}
          </Text>
          <Text style={styles.small} verbatim>
            Last sync: {person.last_sync ?? "not reported"}
          </Text>
          <View style={styles.row}>
            <View style={styles.stat}>
              <Text style={styles.statValue} verbatim>
                {person.visits_this_week}
              </Text>
              <Text style={styles.label}>VISITS THIS WEEK</Text>
            </View>
            <View style={styles.stat}>
              <Text
                style={[styles.statValue, { color: colors.orange }]}
                verbatim
              >
                {person.overdue}
              </Text>
              <Text style={styles.label}>OVERDUE</Text>
            </View>
          </View>
          {person.overdue > 0 && (
            <Text style={styles.body}>
              Check whether this worker needs help resolving overdue follow-ups.
            </Text>
          )}
        </Card>
      ))}
      {online && !loading && !people.length && !error && (
        <Card>
          <Text style={styles.body}>
            No workers assigned yet. Ask your programme administrator to create
            an assignment.
          </Text>
        </Card>
      )}
      <Button
        label="View assigned families & histories"
        onPress={onFamilies}
        disabled={!online}
      />
    </>
  );
}
export function Admin({ online }: { online: boolean }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [supervisor, setSupervisor] = useState("");
  const [worker, setWorker] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function load() {
    setBusy(true);
    setError("");
    try {
      setUsers(await api<AdminUser[]>("/admin/users"));
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not load accounts.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function assign(remove: boolean) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (remove) {
        await api(
          `/admin/assignments?supervisor_id=${encodeURIComponent(supervisor)}&worker_id=${encodeURIComponent(worker)}`,
          "DELETE",
        );
      } else {
        await api("/admin/assignments", "POST", {
          supervisor_id: supervisor,
          worker_id: worker,
        });
      }
      setMessage(remove ? "Assignment removed." : "Assignment saved.");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update assignment.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={styles.label}>PROGRAMME ADMINISTRATION</Text>
      <Text style={styles.title}>Connect your team</Text>
      <Card>
        <Text style={styles.body}>
          Provision phone-verified workers using the backend operator CLI.
          Administrators manage assignments without unrestricted access to
          patient records.
        </Text>
        <Button
          label="Load provisioned accounts"
          disabled={!online}
          busy={busy}
          onPress={() => void load()}
        />
        <Text style={styles.small}>Choose a supervisor or clinician</Text>
        <Chips
          values={users
            .filter(
              (u) => ["supervisor", "clinical"].includes(u.role) && u.active,
            )
            .map((u) => ({ value: u.id, label: `${u.name} · ${u.area}` }))}
          selected={supervisor}
          onChange={setSupervisor}
        />
        <Text style={styles.small}>Choose a worker</Text>
        <Chips
          values={users
            .filter((u) => u.role === "worker" && u.active)
            .map((u) => ({ value: u.id, label: `${u.name} · ${u.area}` }))}
          selected={worker}
          onChange={setWorker}
        />
        <Button
          label="Assign worker"
          busy={busy}
          disabled={!online || !supervisor || !worker}
          onPress={() => void assign(false)}
        />
        <Button
          secondary
          label="Remove assignment"
          busy={busy}
          disabled={!online || !supervisor || !worker}
          onPress={() => void assign(true)}
        />
      </Card>
      {message ? (
        <Text accessibilityRole="alert" style={styles.body}>
          {message}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

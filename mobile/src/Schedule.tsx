import { useState } from "react";
import { View } from "react-native";
import { indiaDate, validDate } from "./core";
import type { Beneficiary, Task } from "./types";
import { Button, Card, Chips, colors, Field, styles, Text } from "./ui";
export default function Schedule({
  tasks,
  people,
  canWrite,
  onUpdate,
}: {
  tasks: Task[];
  people: Beneficiary[];
  canWrite: boolean;
  onUpdate: (
    task: Task,
    dueDate: string,
    reason: string,
    complete: boolean,
    resolved?: boolean,
  ) => Promise<void>;
}) {
  const [filter, setFilter] = useState<
    "today" | "week" | "overdue" | "all" | "done"
  >("today");
  const date = indiaDate();
  const weekEnd = new Date(Date.parse(`${date}T00:00:00Z`) + 6 * 86400000)
    .toISOString()
    .slice(0, 10);
  const shown = tasks.filter((task) =>
    filter === "done"
      ? task.status !== "pending"
      : task.status === "pending" &&
        (filter === "all" ||
          (filter === "today"
            ? task.due_date === date
            : filter === "week"
              ? task.due_date >= date && task.due_date <= weekEnd
              : task.due_date < date)),
  );
  return (
    <>
      <Text style={styles.label}>ONE HOUSEHOLD AT A TIME</Text>
      <Text style={styles.title}>Your schedule</Text>
      <Chips
        values={[
          { value: "today", label: "Today" },
          { value: "week", label: "Next 7 days" },
          { value: "overdue", label: "Overdue" },
          { value: "all", label: "All pending" },
          { value: "done", label: "Completed / resolved" },
        ]}
        selected={filter}
        onChange={setFilter}
      />
      {shown.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          person={people.find((p) => p.id === task.beneficiary_id)}
          canWrite={canWrite}
          onUpdate={onUpdate}
        />
      ))}
      {!shown.length && (
        <Card>
          <Text style={styles.body}>
            No tasks here. A little breathing room.
          </Text>
        </Card>
      )}
      <Text style={styles.small}>
        Completing a task does not invent a visit. Record the visit separately.
        Queued offline changes appear after synchronization.
      </Text>
    </>
  );
}
function TaskCard({
  task,
  person,
  canWrite,
  onUpdate,
}: {
  task: Task;
  person?: Beneficiary;
  canWrite: boolean;
  onUpdate: (
    task: Task,
    due: string,
    reason: string,
    complete: boolean,
    resolved?: boolean,
  ) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [due, setDue] = useState(task.due_date);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(complete: boolean, resolve = false) {
    setError("");
    if (!validDate(due)) return setError("Enter a valid YYYY-MM-DD date.");
    if (due !== task.due_date && reason.trim().length < 3)
      return setError("A rescheduling reason is required.");
    if (resolve && reason.trim().length < 3)
      return setError("A resolution reason is required.");
    setBusy(true);
    try {
      await onUpdate(task, due, reason, complete, resolve);
      setEditing(false);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not update task.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <View style={styles.between}>
        <Text
          style={[
            styles.label,
            task.due_date < indiaDate() &&
              task.status === "pending" && { color: colors.orange },
          ]}
          verbatim
        >
          {task.due_date} · {task.status}
        </Text>
      </View>
      <Text style={styles.subtitle} verbatim>
        {person?.name ?? "Assigned beneficiary"}
      </Text>
      <Text style={styles.small} verbatim>
        {person?.household} · {person?.village}
      </Text>
      <Text style={styles.body} verbatim>
        {task.title}
      </Text>
      {task.original_due_date !== task.due_date && (
        <Text style={styles.small} verbatim>
          Originally due {task.original_due_date} · {task.reason}
        </Text>
      )}
      {task.status === "resolved" && (
        <Text style={styles.small} verbatim>
          {task.reason}
        </Text>
      )}
      {canWrite &&
        task.status === "pending" &&
        (editing ? (
          <>
            {!resolving && (
              <Field
                label="New date · YYYY-MM-DD"
                value={due}
                onChangeText={setDue}
                maxLength={10}
              />
            )}
            <Field
              label={
                resolving ? "Resolution reason" : "Why is the date changing?"
              }
              value={reason}
              onChangeText={setReason}
              maxLength={1000}
            />
            <Button
              label={resolving ? "Confirm resolution" : "Confirm new date"}
              busy={busy}
              onPress={() => void save(false, resolving)}
            />
            <Button
              secondary
              label="Cancel"
              disabled={busy}
              onPress={() => setEditing(false)}
            />
          </>
        ) : (
          <View style={styles.row}>
            <Button
              label="Mark completed"
              busy={busy}
              onPress={() => void save(true)}
            />
            <Button
              secondary
              disabled={busy}
              label="Reschedule"
              onPress={() => {
                setDue(task.due_date);
                setResolving(false);
                setEditing(true);
              }}
            />
            <Button
              secondary
              disabled={busy}
              label="Resolve with reason"
              onPress={() => {
                setDue(task.due_date);
                setReason("");
                setResolving(true);
                setEditing(true);
              }}
            />
          </View>
        ))}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      ) : null}
    </Card>
  );
}

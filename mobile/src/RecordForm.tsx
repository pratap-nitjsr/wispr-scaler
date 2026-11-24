import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { filterBeneficiaries, indiaDate, validDate } from "./core";
import type { Beneficiary, Programme } from "./types";
import { Button, Card, Chips, colors, Field, styles, Text } from "./ui";
export type RecordFields = {
  beneficiary_id: string;
  programme: Programme;
  date: string;
  notes: string;
  title: string;
  facility: string;
};
export default function RecordForm({
  people,
  mode,
  initial,
  message,
  referral = false,
  onSave,
  onClose,
}: {
  people: Beneficiary[];
  mode: "visit" | "task";
  initial?: Partial<RecordFields>;
  message?: string;
  referral?: boolean;
  onSave: (fields: RecordFields) => Promise<void>;
  onClose: () => void;
}) {
  const [person, setPerson] = useState(initial?.beneficiary_id ?? "");
  const [programme, setProgramme] = useState<Programme | "">(
    initial?.programme ?? "",
  );
  const [date, setDate] = useState(initial?.date ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [facility, setFacility] = useState(initial?.facility ?? "");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = people.find((p) => p.id === person);
  const filtered = filterBeneficiaries(people, query);
  async function submit() {
    setError("");
    if (!selected)
      return setError("Choose the exact beneficiary and household.");
    if (mode === "visit" && !programme)
      return setError("Choose the care programme before confirming.");
    if (!validDate(date))
      return setError("Enter a real date in YYYY-MM-DD format.");
    if (mode === "visit" && date > indiaDate())
      return setError("Completed visits cannot be in the future.");
    if (mode === "visit" && notes.trim().length < 3)
      return setError("Describe the completed activity.");
    if (mode === "task" && title.trim().length < 3)
      return setError("Describe the follow-up activity.");
    if (referral && facility.trim().length < 3)
      return setError("Confirm the referral facility.");
    setBusy(true);
    try {
      await onSave({
        beneficiary_id: person,
        programme: programme || "general",
        date,
        notes: notes.trim() || title.trim(),
        title: title.trim() || "Follow-up",
        facility: facility.trim(),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      animationType="slide"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <SafeAreaView style={styles.modal}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.page}
        >
          <Text style={styles.label}>NOTHING IS FINAL UNTIL YOU CONFIRM</Text>
          <Text style={styles.title} verbatim>
            {mode === "visit" ? "Review your visit" : "Plan a follow-up"}
          </Text>
          {message && (
            <View style={styles.notice}>
              <Text style={styles.body}>{message}</Text>
            </View>
          )}
          <Card>
            <Field
              label="Find the beneficiary"
              value={query}
              onChangeText={setQuery}
              placeholder="Name or household"
            />
            {selected && (
              <Text style={styles.body} verbatim>
                Selected: {selected.name} · {selected.household}
              </Text>
            )}
            <Chips
              values={filtered.map((p) => ({
                value: p.id,
                label: `${p.name} · ${p.household}`,
              }))}
              selected={person}
              onChange={(id) => {
                setPerson(id);
                const found = people.find((p) => p.id === id);
                if (found) setProgramme(found.programme);
              }}
            />
            {!filtered.length && (
              <Text style={styles.small}>
                No match. Add this beneficiary in Families first.
              </Text>
            )}
          </Card>
          {mode === "visit" && (
            <Card>
              <Text style={styles.small}>Care programme</Text>
              <Chips<Programme | "">
                values={[
                  { value: "antenatal", label: "Antenatal" },
                  { value: "newborn", label: "Newborn" },
                  { value: "immunization", label: "Immunization" },
                  { value: "general", label: "General" },
                ]}
                selected={programme}
                onChange={setProgramme}
              />
            </Card>
          )}
          <Field
            label={
              mode === "visit"
                ? "Visit date · YYYY-MM-DD"
                : "Follow-up date · YYYY-MM-DD"
            }
            value={date}
            onChangeText={setDate}
            placeholder={indiaDate()}
            maxLength={10}
          />
          <Button
            secondary
            label="Use today's date"
            onPress={() => setDate(indiaDate())}
          />
          {mode === "task" ? (
            <Field
              label="Follow-up activity"
              value={title}
              onChangeText={setTitle}
              maxLength={200}
            />
          ) : (
            <Field
              label="Completed activities, observations, counselling or referral"
              value={notes}
              onChangeText={setNotes}
              multiline
              maxLength={4000}
            />
          )}
          {referral && (
            <Field
              label="Referral facility"
              value={facility}
              onChangeText={setFacility}
              maxLength={200}
            />
          )}
          <Text style={styles.small}>
            Check the household, date and details carefully. This records your
            work, not an AI diagnosis. Follow-up dates are worker-entered, not
            clinically calculated.
          </Text>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: colors.orange }}>
              {error}
            </Text>
          ) : null}
          <Button
            label="Confirm & save"
            onPress={() => void submit()}
            busy={busy}
          />
          <Button secondary label="Cancel" disabled={busy} onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

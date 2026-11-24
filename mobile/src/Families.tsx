import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "./api";
import { filterBeneficiaries } from "./core";
import type { Beneficiary, Programme, Visit } from "./types";
import { Button, Card, Chips, colors, Field, styles, Text } from "./ui";
export default function Families({
  people,
  canWrite,
  online,
  onChanged,
  onRecord,
}: {
  people: Beneficiary[];
  canWrite: boolean;
  online: boolean;
  onChanged: () => Promise<void>;
  onRecord: (person: Beneficiary) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Beneficiary | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState(false);
  const [name, setName] = useState("");
  const [household, setHousehold] = useState("");
  const [village, setVillage] = useState("");
  const [programme, setProgramme] = useState<Programme>("general");
  const [birthDate, setBirthDate] = useState("");
  const [deliverySetting, setDeliverySetting] = useState<
    "home" | "institutional"
  >("institutional");
  const [aliases, setAliases] = useState("");
  const [editing, setEditing] = useState<Visit | null>(null);
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const filtered = filterBeneficiaries(people, query);
  async function open(person: Beneficiary) {
    setSelected(person);
    setVisits([]);
    setError("");
    setBusy(true);
    try {
      if (!online)
        throw new Error(
          "Visit history requires a connection. It is not cached on this device.",
        );
      setVisits(await api<Visit[]>(`/beneficiaries/${person.id}/history`));
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not load history.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function create() {
    setBusy(true);
    setError("");
    try {
      if (name.trim().length < 2 || !household.trim() || !village.trim())
        throw new Error("Enter a name, household identifier and village.");
      await api("/beneficiaries", "POST", {
        name,
        household,
        village,
        programme,
        aliases: aliases
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
        birth_date: programme === "newborn" ? birthDate || null : null,
        delivery_setting: programme === "newborn" ? deliverySetting : null,
      });
      setAdd(false);
      setName("");
      setHousehold("");
      setVillage("");
      await onChanged();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not create beneficiary.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function correct() {
    if (!editing || !selected) return;
    setBusy(true);
    setError("");
    try {
      await api(`/visits/${editing.id}`, "PATCH", {
        version: editing.version,
        notes,
        reason,
      });
      setEditing(null);
      setNotes("");
      setReason("");
      await open(selected);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save correction.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Text style={styles.label}>PEOPLE, NOT PAPERWORK</Text>
      <Text style={styles.title}>Your families</Text>
      <Field
        label="Search assigned beneficiaries"
        value={query}
        onChangeText={setQuery}
        placeholder="Name or household identifier"
      />
      {canWrite && (
        <Button
          secondary
          label="+ Add a beneficiary"
          disabled={!online}
          onPress={() => {
            setAdd(true);
            setError("");
          }}
        />
      )}
      <Text style={styles.small} verbatim>
        {filtered.length} assigned records · duplicate names are shown with
        household IDs
      </Text>
      {filtered.map((person) => (
        <Card key={person.id}>
          <View style={styles.between}>
            <View style={styles.row}>
              <View style={styles.avatar}>
                <Text style={styles.subtitle} verbatim>
                  {person.name.charAt(0)}
                </Text>
              </View>
              <View>
                <Text style={styles.subtitle} verbatim>
                  {person.name}
                </Text>
                <Text style={styles.small} verbatim>
                  {person.household} · {person.village}
                </Text>
              </View>
            </View>
          </View>
          <Text style={styles.small} verbatim>
            {person.programme.toUpperCase()}
            {person.fictional ? " · FICTIONAL DEMO" : ""}
          </Text>
          <View style={styles.row}>
            <Button
              secondary
              label="History"
              onPress={() => void open(person)}
            />
            {canWrite && (
              <Button label="Record visit" onPress={() => onRecord(person)} />
            )}
          </View>
        </Card>
      ))}
      {!filtered.length && (
        <Text style={styles.body}>No matching families.</Text>
      )}
      {(add || selected) && (
        <Modal
          animationType="slide"
          onRequestClose={() => {
            if (!busy) {
              setAdd(false);
              setSelected(null);
              setEditing(null);
            }
          }}
        >
          <SafeAreaView style={styles.modal}>
            <ScrollView
              contentContainerStyle={styles.page}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.title} verbatim>
                {add
                  ? "Add a beneficiary"
                  : `${selected?.name} · ${selected?.household}`}
              </Text>
              {add ? (
                <>
                  <Text style={styles.small}>
                    Only record information you are authorized to collect. New
                    records belong to your assignment.
                  </Text>
                  <Field
                    label="Full name"
                    value={name}
                    onChangeText={setName}
                    maxLength={120}
                  />
                  <Field
                    label="Household identifier"
                    value={household}
                    onChangeText={setHousehold}
                    maxLength={80}
                  />
                  <Field
                    label="Village / locality"
                    value={village}
                    onChangeText={setVillage}
                    maxLength={120}
                  />
                  <Chips<Programme>
                    values={[
                      { value: "general", label: "General" },
                      { value: "antenatal", label: "Antenatal" },
                      { value: "newborn", label: "Newborn" },
                      { value: "immunization", label: "Immunization" },
                    ]}
                    selected={programme}
                    onChange={setProgramme}
                  />
                  <Field
                    label="Name aliases in other languages (comma-separated)"
                    value={aliases}
                    onChangeText={setAliases}
                  />
                  {programme === "newborn" && (
                    <>
                      <Field
                        label="Date of birth · YYYY-MM-DD"
                        value={birthDate}
                        onChangeText={setBirthDate}
                        maxLength={10}
                      />
                      <Chips<"home" | "institutional">
                        values={[
                          {
                            value: "institutional",
                            label: "Institutional delivery",
                          },
                          { value: "home", label: "Home delivery" },
                        ]}
                        selected={deliverySetting}
                        onChange={setDeliverySetting}
                      />
                      <Text style={styles.small}>
                        An assigned clinician must review routine-care
                        eligibility before schedule proposals are available.
                      </Text>
                    </>
                  )}
                  <Button
                    label="Confirm beneficiary"
                    busy={busy}
                    onPress={() => void create()}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>CONFIRMED VISIT HISTORY</Text>
                  {busy && <Text style={styles.small}>Loading…</Text>}
                  {!busy && !visits.length && !error && (
                    <Text style={styles.body}>No confirmed visits yet.</Text>
                  )}
                  {editing ? (
                    <Card>
                      <Text style={styles.small} verbatim>
                        Correction to visit {editing.id} · version{" "}
                        {editing.version}. The original remains in the audit
                        history.
                      </Text>
                      <Field
                        label="Corrected notes"
                        multiline
                        value={notes}
                        onChangeText={setNotes}
                        maxLength={4000}
                      />
                      <Field
                        label="Reason for correction"
                        value={reason}
                        onChangeText={setReason}
                        maxLength={1000}
                      />
                      <Button
                        label="Confirm correction"
                        busy={busy}
                        onPress={() => void correct()}
                      />
                      <Button
                        secondary
                        label="Cancel correction"
                        onPress={() => setEditing(null)}
                        disabled={busy}
                      />
                    </Card>
                  ) : (
                    visits.map((visit) => (
                      <Card key={visit.id}>
                        <Text style={styles.label} verbatim>
                          {visit.date} · {visit.programme}
                        </Text>
                        <Text style={styles.body} verbatim>
                          {visit.notes}
                        </Text>
                        <Text selectable style={styles.small} verbatim>
                          Record {visit.id} · v{visit.version}
                        </Text>
                        {canWrite && (
                          <Button
                            secondary
                            label="Correct notes"
                            onPress={() => {
                              setEditing(visit);
                              setNotes(visit.notes);
                              setReason("");
                              setError("");
                            }}
                          />
                        )}
                      </Card>
                    ))
                  )}
                </>
              )}
              {error ? (
                <Text
                  accessibilityRole="alert"
                  style={{ color: colors.orange }}
                >
                  {error}
                </Text>
              ) : null}
              <Button
                secondary
                label="Close"
                disabled={busy}
                onPress={() => {
                  setAdd(false);
                  setSelected(null);
                  setEditing(null);
                }}
              />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

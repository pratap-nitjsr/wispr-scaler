import { useEffect, useRef, useState } from "react";
import { Alert, AppState, View } from "react-native";
import * as Speech from "expo-speech";
import { api } from "./api";
import { voiceLocales } from "./i18n";
import { loadVoiceText, saveVoiceText } from "./storage";
import type {
  AssistantResult,
  Beneficiary,
  Preferences,
  Report,
} from "./types";
import RecordForm from "./RecordForm";
import { Button, Card, colors, Field, styles, Text } from "./ui";
import VoiceRecorder from "./VoiceRecorder";
export default function Assistant({
  uid,
  people,
  preferences,
  online,
  enabled,
  wisprEnabled,
  aiProvider,
  onSaved,
  onReport,
}: {
  uid: string;
  people: Beneficiary[];
  preferences: Preferences;
  online: boolean;
  enabled: boolean;
  aiProvider: string;
  wisprEnabled: boolean;
  onSaved: (beneficiaryId?: string) => Promise<void>;
  onReport: (report: Report) => void;
}) {
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<AssistantResult | null>(null);
  const [review, setReview] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
  }, [text]);
  useEffect(() => {
    let active = true;
    loadVoiceText(uid)
      .then((value) => {
        if (active) {
          setText(value);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setError("Could not read the encrypted draft.");
      });
    return () => {
      active = false;
      void Speech.stop();
    };
  }, [uid]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") void Speech.stop();
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      saveVoiceText(uid, text).catch(() =>
        setError(
          "Draft could not be saved on this device. Keep this screen open.",
        ),
      );
    }, 500);
    return () => clearTimeout(timer);
  }, [text, ready, uid]);
  useEffect(
    () => () => {
      void saveVoiceText(uid, latest.current).catch(() => undefined);
    },
    [uid],
  );
  async function interpret() {
    setBusy(true);
    setError("");
    setResult(null);
    setNotice("");
    try {
      await saveVoiceText(uid, text);
      const response = await api<AssistantResult>(
        "/assistant/interpret",
        "POST",
        {
          transcript: text,
          language: preferences.speech,
          response_language: preferences.response,
          consent_to_external_ai: consent,
        },
      );
      setResult(response);
      setConsent(false);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not interpret.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function readAloud() {
    const message =
      result?.kind === "answer" ||
      result?.kind === "tasks" ||
      result?.kind === "report"
        ? result.message
        : result?.kind === "proposal"
          ? `${result.clarification}. ${result.action.notes ?? result.action.title ?? ""}`
          : result?.kind === "history"
            ? `${result.beneficiary.name}. ${result.visits.map((visit) => `${visit.date}: ${visit.notes}`).join(". ")}`
            : "Review the results on the screen.";
    const voices = await Speech.getAvailableVoicesAsync();
    const locale = voiceLocales[preferences.response];
    if (
      !voices.some((voice) =>
        voice.language.toLowerCase().startsWith(locale.slice(0, 2)),
      )
    ) {
      Alert.alert(
        "Voice unavailable",
        "Install a text-to-speech voice for this language in Android settings.",
      );
      return;
    }
    Speech.speak(message, { language: locale });
  }
  return (
    <>
      <Text style={styles.label}>YOUR FIELDWORK COMPANION</Text>
      <Text style={styles.title}>Speak. Review.{"\n"}Confirm.</Text>
      <View style={styles.hero}>
        <Text style={[styles.subtitle, { color: "white" }]}>
          One visit. In your own words.
        </Text>
        <Text style={[styles.body, { color: "#DFEDDF" }]}>
          Use the microphone below to transcribe with Wispr, or type. An
          installed Wispr Flow floating bubble can also insert text in this
          field.
        </Text>
      </View>
      <VoiceRecorder
        language={preferences.speech}
        online={online}
        enabled={wisprEnabled}
        onTranscript={(value) => {
          setText((previous) => (previous ? `${previous}\n${value}` : value));
          setResult(null);
          setConsent(false);
        }}
      />
      <Field
        label="Visit notes or a request"
        multiline
        value={text}
        onChangeText={(value) => {
          setText(value);
          setResult(null);
          setConsent(false);
        }}
        maxLength={4000}
        placeholder="Aaj Meena ke ghar visit kiya…"
        editable={ready && !busy}
      />
      <Text style={styles.small}>
        Text drafts are encrypted on this device. Wispr transcription and AI
        interpretation are separate services with separate consent. Offline
        speech recognition is not included.
      </Text>
      {!online && (
        <View style={styles.notice}>
          <Text style={styles.body}>
            Offline. Your text stays here; AI needs a connection.
          </Text>
        </View>
      )}
      {!enabled && (
        <View style={styles.notice}>
          <Text style={styles.body}>
            AI has not been enabled by your operator. Manual visit and follow-up
            forms still work.
          </Text>
        </View>
      )}
      <Button
        secondary
        label={
          consent
            ? "Allowed for this request · send transcript to the AI service"
            : "Allow this transcript to be sent to the AI service"
        }
        disabled={busy}
        onPress={() => setConsent(!consent)}
      />
      {enabled && (
        <Text style={styles.small} verbatim>
          AI · {aiProvider}
        </Text>
      )}
      <Button
        label="Prepare a draft"
        busy={busy}
        disabled={
          !ready || !online || !enabled || !consent || text.trim().length < 3
        }
        onPress={() => void interpret()}
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityRole="alert" style={styles.body}>
          {notice}
        </Text>
      ) : null}
      {result && (
        <Card>
          <Text style={styles.label}>ASSISTANT RESULT · REVIEW REQUIRED</Text>
          {result.kind === "answer" && (
            <Text style={styles.body} verbatim>
              {result.message}
            </Text>
          )}
          {result.kind === "report" && (
            <>
              <Text style={styles.body} verbatim>
                {result.message}
              </Text>
              <Button
                label="Review report & source records"
                onPress={() => onReport(result.report)}
              />
            </>
          )}
          {result.kind === "proposal" && (
            <>
              <Text style={styles.subtitle} verbatim>
                {result.action.intent.replaceAll("_", " ")}
              </Text>
              <Text style={styles.body} verbatim>
                {result.clarification}
              </Text>
              <Text style={styles.small} verbatim>
                {result.action.beneficiary_name ?? "Beneficiary not identified"}{" "}
                · {result.action.programme ?? "Programme not identified"}
              </Text>
              <Text style={styles.body} verbatim>
                {result.action.notes ?? result.action.title}
              </Text>
              <Button
                label="Review all fields"
                onPress={() => setReview(true)}
              />
            </>
          )}
          {result.kind === "tasks" &&
            (result.tasks.length ? (
              result.tasks.map((task) => (
                <View key={task.id}>
                  <Text style={styles.body} verbatim>
                    {task.title}
                  </Text>
                  <Text style={styles.small} verbatim>
                    {people.find((p) => p.id === task.beneficiary_id)?.name} ·{" "}
                    {task.due_date}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.body}>No matching pending tasks.</Text>
            ))}
          {result.kind === "history" && (
            <>
              <Text style={styles.subtitle} verbatim>
                {result.beneficiary.name} · {result.beneficiary.household}
              </Text>
              {result.visits.length ? (
                result.visits.map((visit) => (
                  <Text key={visit.id} style={styles.body} verbatim>
                    {visit.date} · {visit.notes}
                  </Text>
                ))
              ) : (
                <Text style={styles.body}>No confirmed visits yet.</Text>
              )}
            </>
          )}
          <Button
            secondary
            label="Read result aloud (original text)"
            onPress={() =>
              void readAloud().catch(() =>
                setError("Text-to-speech is unavailable."),
              )
            }
          />
          <Text style={styles.small}>
            Playback uses the chosen voice; it does not translate the text.
          </Text>
          <Button
            secondary
            label="Stop speaking"
            onPress={() => void Speech.stop()}
          />
        </Card>
      )}
      {review && result?.kind === "proposal" && (
        <RecordForm
          referral={result.action.intent === "record_referral"}
          people={people}
          mode={result.action.intent === "create_followup" ? "task" : "visit"}
          initial={{
            beneficiary_id:
              result.candidates.length === 1 ? result.candidates[0]?.id : "",
            programme: result.action.programme ?? undefined,
            date:
              result.action.intent === "create_followup"
                ? (result.action.due_date ?? "")
                : (result.action.visit_date ?? ""),
            notes: result.action.notes ?? "",
            title: result.action.title ?? "",
            facility: result.action.referral_facility ?? "",
          }}
          message={result.clarification}
          onClose={() => setReview(false)}
          onSave={async (fields) => {
            await api(`/assistant/${result.id}/confirm`, "POST", fields);
            setReview(false);
            setResult(null);
            setText("");
            await saveVoiceText(uid, "");
            setNotice("Confirmed and saved to the server.");
            await onSaved(fields.beneficiary_id);
          }}
        />
      )}
    </>
  );
}

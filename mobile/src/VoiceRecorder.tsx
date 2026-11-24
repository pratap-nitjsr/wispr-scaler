import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File } from "expo-file-system";
import { transcribeAudio } from "./api";
import { Button, colors, styles, Text } from "./ui";

function deleteRecording(uri: string | null) {
  if (!uri) return;
  const file = new File(uri);
  if (file.exists) file.delete();
}

export default function VoiceRecorder({
  language,
  online,
  enabled,
  onTranscript,
}: {
  language: string;
  online: boolean;
  enabled: boolean;
  onTranscript: (text: string) => void;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [recorded, setRecorded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const uriRef = useRef<string | null>(null);
  const mounted = useRef(true);
  const stopping = useRef<Promise<void> | null>(null);
  function discard() {
    deleteRecording(uriRef.current);
    uriRef.current = null;
    if (mounted.current) setRecorded(null);
  }
  async function stop() {
    if (stopping.current) return stopping.current;
    stopping.current = (async () => {
      await recorder.stop();
      const uri = recorder.uri;
      if (mounted.current) {
        uriRef.current = uri;
        setRecorded(uri);
      } else {
        deleteRecording(uri);
      }
      await setAudioModeAsync({ allowsRecording: false });
    })();
    try {
      await stopping.current;
    } finally {
      stopping.current = null;
    }
  }
  async function start() {
    setBusy(true);
    setError("");
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!mounted.current) return;
      if (!permission.granted)
        throw new Error("Microphone permission was denied.");
      discard();
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      if (!mounted.current) {
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      await recorder.prepareToRecordAsync();
      uriRef.current = recorder.uri;
      if (!mounted.current) {
        discard();
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      recorder.record();
      setConsent(false);
    } catch (failure) {
      discard();
      await setAudioModeAsync({ allowsRecording: false }).catch(
        () => undefined,
      );
      if (mounted.current)
        setError(
          failure instanceof Error ? failure.message : "Could not record.",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function send() {
    if (!recorded || !consent) return;
    setBusy(true);
    setError("");
    try {
      const response = await transcribeAudio(recorded, language);
      if (!mounted.current) return;
      onTranscript(response.text);
      discard();
      setConsent(false);
    } catch (failure) {
      if (mounted.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "Transcription failed. You can retry or discard this recording.",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (!state.isRecording) return;
    const timer = setTimeout(() => {
      void stop().catch(() => {
        if (mounted.current) setError("Could not stop recording.");
      });
    }, 90000);
    const subscription = AppState.addEventListener("change", (value) => {
      if (value !== "active") void stop().catch(() => undefined);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
    // Duration and lifecycle track the recorder, not the component's transient UI.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isRecording]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // Capture the path before Expo releases its native recorder.
      const uri = uriRef.current ?? recorder.uri;
      deleteRecording(uri);
      if (recorder.isRecording) void stop().catch(() => undefined);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
    // The recorder remains stable for this component's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder]);
  return (
    <View style={styles.card}>
      <Text style={styles.subtitle}>In-app Wispr voice input</Text>
      <Text style={styles.small}>
        Record up to 90 seconds. Upload happens only after your permission.
        Audio is temporary on this device and converted on the backend; no raw
        audio is retained by ASHA Saathi.
      </Text>
      <Button
        label={state.isRecording ? "Stop recording" : "Record voice note"}
        disabled={busy || !online || !enabled}
        onPress={() =>
          void (state.isRecording ? stop() : start()).catch(() =>
            setError("Recording failed."),
          )
        }
      />
      {state.isRecording && (
        <Text style={styles.body} verbatim>
          Recording · {Math.round(state.durationMillis / 1000)} seconds
        </Text>
      )}
      {recorded && (
        <>
          <Button
            secondary
            label={
              consent
                ? "Allowed for this recording · send to Wispr"
                : "Allow this recording to be sent to Wispr"
            }
            onPress={() => setConsent(!consent)}
            disabled={busy}
          />
          <Button
            label="Transcribe with Wispr"
            disabled={!consent || !online || !enabled}
            busy={busy}
            onPress={() => void send()}
          />
          <Button
            secondary
            label="Discard recording"
            disabled={busy}
            onPress={discard}
          />
        </>
      )}
      {!enabled && (
        <Text style={styles.small}>
          The operator must configure approved Wispr API access.
        </Text>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: colors.orange }}>
          {error}
        </Text>
      )}
    </View>
  );
}

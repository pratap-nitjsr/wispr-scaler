import { useState } from "react";
import {
  getAuth,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from "@react-native-firebase/auth";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import type { Language } from "./types";
import { languageNames } from "./i18n";
import { Button, Card, Chips, colors, Field, styles, Text } from "./ui";
import { LocaleProvider } from "./locale";
import { configurationError } from "./api";
export default function Login({
  onLanguageChange,
}: {
  onLanguageChange: (language: Language) => void;
}) {
  const [language, setLanguage] = useState<Language>("en");
  const [phone, setPhone] = useState("+91");
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(
    null,
  );
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setError("");
    setBusy(true);
    try {
      if (confirmation) {
        if (!/^\d{6}$/.test(code))
          throw new Error("Enter the six-digit SMS code.");
        await confirmation.confirm(code);
      } else {
        if (!consent)
          throw new Error(
            "Please read and accept the phone verification notice.",
          );
        if (!/^\+[1-9]\d{7,14}$/.test(phone))
          throw new Error(
            "Use international format, e.g. +91 followed by your number.",
          );
        const configError = configurationError();
        if (configError) throw new Error(configError);
        setConfirmation(await signInWithPhoneNumber(getAuth(), phone));
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <LocaleProvider language={language}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.page, { paddingTop: 44 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.label}>A COMPANION FOR COMMUNITY CARE</Text>
          <View
            style={[styles.avatar, { height: 72, width: 72, borderRadius: 24 }]}
          >
            <Text style={{ fontSize: 36, color: colors.green }}>+</Text>
          </View>
          <Text style={[styles.title, { fontSize: 46 }]}>
            ASHA{"\n"}Saathi<Text style={{ color: colors.green }}>.</Text>
          </Text>
          <Text style={styles.body} verbatim>
            {language === "hi"
              ? "आपकी आवाज़। आपका काम। आपका साथी।"
              : language === "kn"
                ? "ನಿಮ್ಮ ಧ್ವನಿ. ನಿಮ್ಮ ಕೆಲಸ. ನಿಮ್ಮ ಸಂಗಾತಿ."
                : "Your voice. Your work.\nA companion for every visit."}
          </Text>
          <Chips
            values={(Object.keys(languageNames) as Language[]).map((value) => ({
              value,
              label: languageNames[value],
            }))}
            selected={language}
            onChange={(value) => {
              setLanguage(value);
              onLanguageChange(value);
            }}
          />
          <Card>
            <Text style={styles.subtitle} verbatim>
              {confirmation
                ? "Check your messages"
                : "Welcome, care starts here"}
            </Text>
            {confirmation ? (
              <Field
                label={`SMS code sent to ${phone}`}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="sms-otp"
              />
            ) : (
              <>
                <Field
                  label="Mobile number · international format"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                />
                <Text style={styles.small}>
                  Firebase/Google processes your phone number for authentication
                  and abuse prevention. SMS charges may apply. Only
                  administrator-approved accounts can access care records.
                </Text>
                <Button
                  secondary
                  label={
                    consent
                      ? "Accepted · phone verification notice"
                      : "I accept phone verification"
                  }
                  onPress={() => setConsent(!consent)}
                />
              </>
            )}
            {error ? (
              <Text accessibilityRole="alert" style={{ color: colors.orange }}>
                {error}
              </Text>
            ) : null}
            <Button
              label={
                confirmation ? "Verify & continue" : "Send verification code"
              }
              onPress={() => void submit()}
              busy={busy}
            />
            {confirmation && (
              <Button
                secondary
                disabled={busy}
                label="Use another number / resend"
                onPress={() => {
                  setConfirmation(null);
                  setCode("");
                }}
              />
            )}
          </Card>
          <Text style={styles.small}>
            Not an emergency or diagnostic service. Contact your ANM/PHC for
            clinical decisions.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </LocaleProvider>
  );
}

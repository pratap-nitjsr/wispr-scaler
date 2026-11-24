import { getAuth, getIdToken } from "@react-native-firebase/auth";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { SendError } from "./core";

const baseURL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const allowHTTP = process.env.EXPO_PUBLIC_ALLOW_HTTP === "true";

export function configurationError(): string | null {
  if (!baseURL)
    return "Set EXPO_PUBLIC_API_URL in mobile/.env, then restart Metro.";
  if (
    !/^https:\/\//.test(baseURL) &&
    !(allowHTTP && /^http:\/\//.test(baseURL))
  ) {
    return "An HTTPS API URL is required (HTTP can be enabled for local development only).";
  }
  return null;
}

async function authorizedFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const configError = configurationError();
  if (configError) throw new Error(configError);
  const user = getAuth().currentUser;
  if (!user) throw new Error("Sign in first.");
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    init?.body instanceof FormData ? 120_000 : 45_000,
  );
  try {
    const response = await fetch(`${baseURL}${path}`, {
      ...init,
      headers: {
        ...(init?.body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        Authorization: `Bearer ${await getIdToken(user)}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as {
        detail?: unknown;
      } | null;
      const detail =
        typeof data?.detail === "string"
          ? data.detail
          : `Request failed (${response.status}). Check the fields and try again.`;
      const error: SendError = new Error(detail);
      error.status = response.status;
      throw error;
    }

    return response;
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeAudio(uri: string, language: string) {
  const form = new FormData();
  form.append("audio", {
    uri,
    type: "audio/mp4",
    name: "recording.m4a",
  } as unknown as Blob);
  form.append("language", language);
  form.append("consent", "true");
  const response = await authorizedFetch("/speech/transcribe", {
    method: "POST",
    body: form,
  });
  return (await response.json()) as { text: string; detected_language: string };
}

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await authorizedFetch(path, {
    method,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return (await response.json()) as T;
}

export async function sharePDF(start: string, end: string) {
  return shareDocument(`/reports/pdf?start=${start}&end=${end}`);
}

export async function shareDocument(path: string) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing is not available on this device.");
  }
  const response = await authorizedFetch(path);
  const file = new File(Paths.cache, `asha-report-${Date.now()}.pdf`);
  try {
    file.create();
    file.write(new Uint8Array(await response.arrayBuffer()));
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/pdf",
      dialogTitle: "Share draft activity report",
    });
  } finally {
    if (file.exists) file.delete();
  }
}

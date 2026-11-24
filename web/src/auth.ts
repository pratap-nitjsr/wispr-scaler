import { initializeApp } from "firebase/app";
import {
  browserSessionPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";

export const configured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID &&
  import.meta.env.VITE_API_URL,
);

export const auth = configured
  ? getAuth(
      initializeApp({
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID,
      }),
    )
  : null;

export const persistenceReady = auth
  ? setPersistence(auth, browserSessionPersistence)
  : Promise.resolve();

export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const user = auth?.currentUser;
  if (!user) throw new Error("Sign in first.");
  const base = (import.meta.env.VITE_API_URL as string).replace(/\/$/, "");
  if (
    !base.startsWith("https://") &&
    !(import.meta.env.VITE_ALLOW_HTTP === "true" && base.startsWith("http://"))
  ) {
    throw new Error("HTTPS is required outside local development.");
  }
  const response = await fetch(base + path, {
    method,
    headers: {
      Authorization: `Bearer ${await user.getIdToken()}`,
      "Content-Type": "application/json",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(45000),
  });
  if (auth?.currentUser?.uid !== user.uid)
    throw new Error("Account changed; reload the console.");
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(
      typeof payload?.detail === "string"
        ? payload.detail
        : `Request failed (${response.status})`,
    );
  }
  if (
    /application\/pdf|text\/csv/.test(
      response.headers.get("Content-Type") ?? "",
    )
  )
    return (await response.blob()) as T;
  return (await response.json()) as T;
}

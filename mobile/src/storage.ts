import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { Draft, Snapshot } from "./types";

const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
// Small chunks also fit older iOS keychain limits for code-mixed Unicode text.
const chunkSize = 350;

async function read<T>(key: string): Promise<T | null> {
  await writes.get(key)?.catch(() => undefined);
  const raw = await SecureStore.getItemAsync(key, options);
  if (!raw) return null;
  const manifest: { generation: string; count: number } = JSON.parse(raw);
  const chunks = await Promise.all(
    Array.from({ length: manifest.count }, (_, i) =>
      SecureStore.getItemAsync(`${key}.${manifest.generation}.${i}`, options),
    ),
  );
  if (chunks.some((chunk) => chunk === null)) {
    throw new Error(
      "Encrypted local data is incomplete. Do not clear storage; contact support.",
    );
  }
  return JSON.parse(chunks.join("")) as T;
}

const writes = new Map<string, Promise<void>>();

function write(key: string, value: unknown): Promise<void> {
  const pending = (writes.get(key) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => writeChunks(key, value));
  writes.set(key, pending);
  return pending;
}

async function writeChunks(key: string, value: unknown): Promise<void> {
  const old = await SecureStore.getItemAsync(key, options);
  const previous = old
    ? (JSON.parse(old) as { generation: string; count: number })
    : null;
  const text = Array.from(JSON.stringify(value));
  const generation = Crypto.randomUUID();
  const count = Math.ceil(text.length / chunkSize);
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(
      `${key}.${generation}.${i}`,
      text.slice(i * chunkSize, (i + 1) * chunkSize).join(""),
      options,
    );
  }
  // Publish only after all chunks exist; interrupted saves retain the old value.
  await SecureStore.setItemAsync(
    key,
    JSON.stringify({ generation, count }),
    options,
  );
  if (previous) {
    await Promise.all(
      Array.from({ length: previous.count }, (_, i) =>
        SecureStore.deleteItemAsync(
          `${key}.${previous.generation}.${i}`,
          options,
        ),
      ),
    ).catch(() => undefined);
  }
}

async function remove(key: string) {
  const raw = await SecureStore.getItemAsync(key, options);
  if (!raw) return;
  const previous: { generation: string; count: number } = JSON.parse(raw);
  await Promise.all(
    Array.from({ length: previous.count }, (_, i) =>
      SecureStore.deleteItemAsync(
        `${key}.${previous.generation}.${i}`,
        options,
      ),
    ),
  );
  await SecureStore.deleteItemAsync(key, options);
}

function key(uid: string, suffix: string) {
  const encoded = Array.from({ length: uid.length }, (_, i) =>
    uid.charCodeAt(i).toString(16).padStart(4, "0"),
  ).join("");
  return `asha.${encoded}.${suffix}`;
}

export const loadDrafts = async (uid: string) =>
  (await read<Draft[]>(key(uid, "drafts"))) ?? [];
export const saveDrafts = (uid: string, drafts: Draft[]) =>
  write(key(uid, "drafts"), drafts);
export const loadSnapshot = (uid: string) =>
  read<Snapshot>(key(uid, "snapshot"));
export const saveSnapshot = (uid: string, snapshot: Snapshot) =>
  write(key(uid, "snapshot"), snapshot);
export const clearSnapshot = (uid: string) => remove(key(uid, "snapshot"));
export const saveVoiceText = (uid: string, text: string) =>
  write(key(uid, "voice"), text);
export const loadVoiceText = async (uid: string) =>
  (await read<string>(key(uid, "voice"))) ?? "";

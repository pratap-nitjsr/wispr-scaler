import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadDrafts, saveDrafts } from "./storage";
import type { Draft } from "./types";

const state = vi.hoisted(() => ({
  items: new Map<string, string>(),
  generation: 0,
  failManifest: false,
}));

vi.mock("expo-crypto", () => ({
  randomUUID: () => `generation-${++state.generation}`,
}));
vi.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "when-unlocked-device-only",
  getItemAsync: async (key: string) => state.items.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    if (state.failManifest && key.endsWith(".drafts"))
      throw new Error("Storage full");
    // Simulate native UTF-8 conversion, including invalid surrogate replacement.
    state.items.set(
      key,
      new TextDecoder().decode(new TextEncoder().encode(value)),
    );
  },
  deleteItemAsync: async (key: string) => {
    state.items.delete(key);
  },
}));

const makeDraft = (notes: string): Draft => ({
  id: "fictional-id",
  path: "/visits",
  method: "POST",
  body: { notes },
  created: "2026-11-14",
});

beforeEach(() => {
  state.items.clear();
  state.failManifest = false;
});

describe("encrypted storage framing", () => {
  it("preserves long multilingual text and emoji across chunk boundaries", async () => {
    const drafts = [makeDraft("काल्पनिक 😊 ಕನ್ನಡ ".repeat(200))];
    await saveDrafts("unicode", drafts);
    expect(await loadDrafts("unicode")).toEqual(drafts);
    for (const value of state.items.values()) {
      expect(new TextEncoder().encode(value).length).toBeLessThan(2048);
    }
  });
  it("keeps the previous complete value if publishing a new manifest fails", async () => {
    const original = [makeDraft("Original fictional notes")];
    await saveDrafts("atomic", original);
    state.failManifest = true;
    await expect(
      saveDrafts("atomic", [makeDraft("New notes")]),
    ).rejects.toThrow("Storage full");
    expect(await loadDrafts("atomic")).toEqual(original);
  });
  it("serializes concurrent saves and isolates distinct account identifiers", async () => {
    await Promise.all([
      saveDrafts("account/a", [makeDraft("First")]),
      saveDrafts("account/a", [makeDraft("Second")]),
      saveDrafts("account_2Fa", [makeDraft("Different account")]),
    ]);
    expect(await loadDrafts("account/a")).toEqual([makeDraft("Second")]);
    expect(await loadDrafts("account_2Fa")).toEqual([
      makeDraft("Different account"),
    ]);
  });
});

import { describe, expect, it } from "vitest";
import {
  filterBeneficiaries,
  indiaDate,
  replayDrafts,
  taskCounts,
  validDate,
} from "./core";
import type { Beneficiary, Draft, Task } from "./types";

describe("multilingual household search", () => {
  it("matches aliases and normalized village names without guessing among duplicate names", () => {
    const people = [
      {
        name: "Meena",
        household: "DEMO-1",
        village: "Café",
        aliases: ["मीना", "ಮೀನಾ"],
      },
      { name: "Meena", household: "DEMO-2", village: "Demo" },
    ] as Beneficiary[];
    expect(filterBeneficiaries(people, " ಮೀನಾ ")).toEqual([people[0]]);
    expect(filterBeneficiaries(people, "मीना")).toEqual([people[0]]);
    expect(filterBeneficiaries(people, "Cafe\u0301")).toEqual([people[0]]);
    expect(filterBeneficiaries(people, "MEENA")).toEqual(people);
    expect(filterBeneficiaries(people, "DEMO-2")).toEqual([people[1]]);
  });
});

describe("fieldwork dates", () => {
  it("uses the India date across UTC midnight and validates calendar dates", () => {
    expect(indiaDate(new Date("2026-11-14T20:00:00Z"))).toBe("2026-11-15");
    expect(validDate("2026-02-29")).toBe(false);
    expect(validDate("2028-02-29")).toBe(true);
    expect(validDate("2026-11-31")).toBe(false);
    expect(validDate("14-11-2026")).toBe(false);
  });
  it("does not count completed overdue tasks", () => {
    const tasks = [
      { status: "pending", due_date: "2026-11-13" },
      { status: "pending", due_date: "2026-11-14" },
      { status: "completed", due_date: "2026-11-12" },
    ] as Task[];
    expect(taskCounts(tasks, "2026-11-14")).toEqual({
      today: 1,
      overdue: 1,
      pending: 2,
    });
  });
});

describe("offline replay", () => {
  const makeDraft = (id: string): Draft => ({
    id,
    path: "/visits",
    method: "POST",
    body: { idempotency_key: id },
    created: "2026-11-14",
  });
  it("persists each success and keeps conflicts with their original payload", async () => {
    const a = makeDraft("a"),
      b = makeDraft("b");
    const persisted: Draft[][] = [];
    const remaining = await replayDrafts(
      [a, b],
      async (draft) => {
        if (draft.id === "b")
          throw Object.assign(new Error("Version conflict"), { status: 409 });
      },
      async (drafts) => {
        persisted.push(drafts);
      },
    );
    expect(persisted).toHaveLength(2);
    expect(remaining).toEqual([{ ...b, error: "Version conflict" }]);
  });
  it("retains a timed-out request and stops before later operations", async () => {
    const drafts = [makeDraft("a"), makeDraft("b")];
    const sent: string[] = [];
    const remaining = await replayDrafts(
      drafts,
      async (draft) => {
        sent.push(draft.id);
        throw new Error("Network timeout");
      },
      async () => undefined,
    );
    expect(sent).toEqual(["a"]);
    expect(remaining).toEqual(drafts);
  });
  it("does not retry a blocked conflict or drop unprocessed drafts", async () => {
    const blocked = { ...makeDraft("a"), error: "Conflict" };
    const drafts = [blocked, makeDraft("b"), makeDraft("c")];
    const sent: string[] = [];
    const remaining = await replayDrafts(
      drafts,
      async (draft) => {
        sent.push(draft.id);
        throw Object.assign(new Error("Expired"), { status: 401 });
      },
      async () => undefined,
    );
    expect(sent).toEqual(["b"]);
    expect(remaining).toEqual(drafts);
  });
});

import type { Beneficiary, Draft, Task } from "./types";

export function filterBeneficiaries(people: Beneficiary[], query: string) {
  const needle = query.trim().normalize("NFC").toLocaleLowerCase();
  return people.filter((person) =>
    [
      person.name,
      person.household,
      person.village,
      ...(person.aliases ?? []),
    ].some((value) =>
      value.normalize("NFC").toLocaleLowerCase().includes(needle),
    ),
  );
}

export function indiaDate(now = new Date()): string {
  const shifted = new Date(now.getTime() + 330 * 60_000);
  return shifted.toISOString().slice(0, 10);
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function taskCounts(tasks: Task[], date: string) {
  const pending = tasks.filter((task) => task.status === "pending");
  return {
    today: pending.filter((task) => task.due_date === date).length,
    overdue: pending.filter((task) => task.due_date < date).length,
    pending: pending.length,
  };
}

export type SendError = Error & { status?: number };

// Keep failures for explicit review; never overwrite a conflicting server version.
export async function replayDrafts(
  drafts: Draft[],
  send: (draft: Draft) => Promise<unknown>,
  persist: (drafts: Draft[]) => Promise<void>,
) {
  let remaining = [...drafts];
  for (const draft of drafts) {
    if (draft.error) continue;
    try {
      await send(draft);
      remaining = remaining.filter((item) => item.id !== draft.id);
      await persist(remaining);
    } catch (error) {
      const failure = error as SendError;
      if (!failure.status || failure.status >= 500 || failure.status === 401)
        break;
      remaining = remaining.map((item) =>
        item.id === draft.id
          ? { ...item, error: failure.message || "Needs review" }
          : item,
      );
      await persist(remaining);
    }
  }
  return remaining;
}

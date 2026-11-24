import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "./types";
import { scheduleLocalReminders } from "./notifications";

const mocks = vi.hoisted(() => ({
  schedule: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock("@react-native-firebase/messaging", () => ({
  deleteToken: vi.fn(),
  getMessaging: vi.fn(),
  getToken: vi.fn(),
  onMessage: vi.fn(),
  onTokenRefresh: vi.fn(),
}));
vi.mock("react-native", () => ({
  Platform: { OS: "android", Version: 33 },
  PermissionsAndroid: {},
}));
vi.mock("./api", () => ({ api: vi.fn() }));
vi.mock("expo-notifications", () => ({
  setNotificationHandler: vi.fn(),
  getPermissionsAsync: async () => ({ granted: true }),
  setNotificationChannelAsync: vi.fn(),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  getAllScheduledNotificationsAsync: async () => [
    { identifier: "asha.task.old.v1" },
    { identifier: "another-app-feature" },
  ],
  cancelScheduledNotificationAsync: mocks.cancel,
  scheduleNotificationAsync: mocks.schedule,
}));

describe("private local reminders", () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-15T00:00:00Z"));
  });
  it("filters overdue work before the device limit and schedules earliest future tasks", async () => {
    const tasks = [
      ...Array.from({ length: 55 }, (_, id) => ({
        id: `old-${id}`,
        status: "pending",
        due_date: "2026-11-14",
        version: 1,
      })),
      ...Array.from({ length: 60 }, (_, id) => ({
        id: `future-${id}`,
        status: "pending",
        due_date: new Date(Date.UTC(2026, 10, 16 + id))
          .toISOString()
          .slice(0, 10),
        version: 2,
      })).reverse(),
    ] as Task[];
    await scheduleLocalReminders(tasks);
    expect(mocks.schedule).toHaveBeenCalledTimes(50);
    expect(mocks.schedule.mock.calls[0]![0].identifier).toBe(
      "asha.task.future-0.v2",
    );
    expect(mocks.schedule.mock.calls[0]![0].trigger.date.toISOString()).toBe(
      "2026-11-16T03:30:00.000Z",
    );
    expect(mocks.schedule.mock.calls[49]![0].identifier).toBe(
      "asha.task.future-49.v2",
    );
  });
  it("cancels only fieldwork reminders when opted out", async () => {
    await scheduleLocalReminders([]);
    expect(mocks.cancel).toHaveBeenCalledExactlyOnceWith("asha.task.old.v1");
    expect(mocks.schedule).not.toHaveBeenCalled();
  });
});

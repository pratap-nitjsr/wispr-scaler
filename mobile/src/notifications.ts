import {
  deleteToken,
  getMessaging,
  getToken,
  onMessage,
  onTokenRefresh,
} from "@react-native-firebase/messaging";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { PermissionsAndroid, Platform } from "react-native";
import { api } from "./api";
import type { Task } from "./types";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function scheduleLocalReminders(tasks: Task[]) {
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("fieldwork", {
      name: "Fieldwork reminders",
      importance: AndroidImportance.DEFAULT,
    });
  }
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of existing) {
    if (item.identifier.startsWith("asha.task.")) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }
  const upcoming = tasks
    .filter(
      (task) =>
        task.status === "pending" &&
        new Date(`${task.due_date}T09:00:00+05:30`).getTime() > Date.now(),
    )
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 50);
  for (const task of upcoming) {
    const date = new Date(`${task.due_date}T09:00:00+05:30`);
    if (date.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `asha.task.${task.id}.v${task.version}`,
      content: {
        title: "ASHA Saathi reminder",
        body: "You have scheduled fieldwork. Open the app to review.",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        channelId: "fieldwork",
      },
    });
  }
}

export async function enableNotifications(tasks: Task[]) {
  if (Platform.OS === "android" && Platform.Version >= 33) {
    const accepted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (accepted !== PermissionsAndroid.RESULTS.GRANTED)
      throw new Error("Notification permission denied.");
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error("Notification permission denied.");
  const token = await getToken(getMessaging());
  await api("/devices", "POST", { token });
  await scheduleLocalReminders(tasks);
}

export function foregroundNotifications(enabled = true) {
  const unsubscribeMessage = onMessage(getMessaging(), (message) => {
    if (!enabled) return;
    void Notifications.scheduleNotificationAsync({
      content: {
        title: message.notification?.title ?? "ASHA Saathi update",
        body: message.notification?.body ?? "Open the app to review updates.",
      },
      trigger: null,
    });
  });
  const unsubscribeToken = onTokenRefresh(getMessaging(), (token) => {
    if (enabled) void api("/devices", "POST", { token }).catch(() => undefined);
  });
  return () => {
    unsubscribeMessage();
    unsubscribeToken();
  };
}

export async function removeNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  try {
    const token = await getToken(getMessaging());
    await api("/devices", "DELETE", { token });
    await deleteToken(getMessaging());
  } catch {
    // Local notifications are removed even if the server is unreachable.
  }
}

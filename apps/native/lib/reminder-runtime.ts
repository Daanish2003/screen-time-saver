/**
 * expo-notifications side of Habit reminders. Local only. The channel uses default importance and
 * never bypasses Do Not Disturb, so the system quiet settings decide. Reminders are rebuilt from
 * the opt-in table whenever Habits or opt-ins change; ids are "habit-reminder:<habitId>:<weekday>".
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { habitDb } from "./db/habits";
import { loadHabits } from "./habit-store";
import { loadReminderIds, planReminders, setReminder } from "./reminders";

const CHANNEL = "habit-reminders";
const PREFIX = "habit-reminder:";

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Habit reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
    bypassDnd: false,
  });
}

/** Asks for notification permission if needed; true when reminders can be shown. */
export async function ensureReminderPermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Cancels our scheduled reminders and schedules the current plan. */
export async function syncReminders(): Promise<void> {
  const db = await habitDb();
  const plan = planReminders(await loadHabits(db), await loadReminderIds(db));
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const s of scheduled) {
    if (s.identifier.startsWith(PREFIX)) {
      await Notifications.cancelScheduledNotificationAsync(s.identifier);
    }
  }
  if (plan.length === 0) return;
  await ensureChannel();
  for (const p of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${p.habitId}:${p.weekday}`,
      content: { title: p.title, body: p.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: p.weekday,
        hour: p.hour,
        minute: p.minute,
        channelId: CHANNEL,
      },
    });
  }
}

/** Turns a Habit's reminder on (asking permission first) or off. Returns false if denied. */
export async function toggleReminder(habitId: string, on: boolean): Promise<boolean> {
  if (on && !(await ensureReminderPermission())) return false;
  await setReminder(await habitDb(), habitId, on, Date.now());
  await syncReminders();
  return true;
}

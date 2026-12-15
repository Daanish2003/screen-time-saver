import Blocker from "../modules/blocker";
import { buildNextUpWidget } from "./next-up-widget";
import type { Habit, HabitLog } from "./habits";
import type { Measurement } from "./measurements";

/**
 * Mirrors the "Next up" widget text to the native widget, which redraws at once. Called when Today
 * loads and after every Habit log; the only other refresh is the native midnight alarm.
 * Only the name (or "Next habit"), the streak and the day cross the bridge.
 */
export function mirrorNextUpWidget(i: {
  habits: Habit[];
  logs: HabitLog[];
  measurements: Measurement[];
  today: string;
}): void {
  const w = buildNextUpWidget(i);
  Blocker.setNextUpWidget(w.label, w.streak, w.day);
}

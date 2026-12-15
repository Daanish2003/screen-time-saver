import { reporter } from "../log";
import { syncReminders } from "../reminder-runtime";
import { nextLocalMidnight } from "../usage";
import { mirrorHabitGates } from "./habit-gates";
import { settleResetProgram } from "./reset";

/**
 * Work that depends on today's date: finish a Reset program whose last day passed, re-mirror the
 * Habit gates (a Habit unscheduled today drops its gate, one scheduled again re-applies it) and
 * rebuild the Habit reminders. Safe to repeat.
 */
export async function refreshDayState(): Promise<void> {
  await settleResetProgram().catch(reporter("app-open"));
  await mirrorHabitGates().catch(reporter("app-open"));
  await syncReminders().catch(reporter("app-open"));
}

/**
 * Runs [refreshDayState] now, on every return to the foreground, and just after each local
 * midnight while the app stays open. Returns the cleanup.
 */
export function watchDayState(onForeground: (cb: () => void) => () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    refreshDayState().catch(reporter("app-open"));
    clearTimeout(timer);
    timer = setTimeout(run, nextLocalMidnight(Date.now()) - Date.now() + 1000);
  };
  run();
  const off = onForeground(run);
  return () => {
    clearTimeout(timer);
    off();
  };
}

import Blocker from "../../modules/blocker";
import { habitGateLines, setHabitGate } from "../habit-gate";
import { habitDb } from "./habits";

/**
 * Mirrors the Habit gates, with "done today" resolved, to the service. Call after anything that
 * changes a gate or its Habit: gate edits, Habit logs, edits and archives, Blocklist changes.
 */
export async function mirrorHabitGates() {
  Blocker.setHabitGates(await habitGateLines(await habitDb(), Date.now()));
}

/** Sets or clears (habitId null) the gate on a Block and mirrors it. */
export async function setBlockGate(pkg: string, habitId: string | null) {
  await setHabitGate(await habitDb(), pkg, habitId);
  await mirrorHabitGates();
}

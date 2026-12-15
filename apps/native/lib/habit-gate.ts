import { loadHabitLogs, loadHabits, type HabitDb } from "./habit-store";
import { isHabitDoneToday, isScheduledOn } from "./habits";
import { dayOf } from "./usage";
import { habitGate } from "./wire";

/**
 * Habit gate (SPEC-v3 section 6): a Block locked until a Habit is done today. Stored in `block_gate`
 * (one row per Block, pkg -> habit_id); the service enforces it like an always-open Schedule that
 * clears once the Habit is logged. Payment mode and Exempt apps still override it.
 */
export interface HabitGateRow {
  pkg: string;
  habitId: string;
}

export async function loadHabitGates(db: HabitDb): Promise<HabitGateRow[]> {
  const rows = (await db.all("SELECT pkg, habit_id FROM block_gate ORDER BY pkg")) as {
    pkg: string;
    habit_id: string;
  }[];
  return rows.map((r) => ({ pkg: r.pkg, habitId: r.habit_id }));
}

/** Gates [pkg] on [habitId], or removes the gate when [habitId] is null. */
export async function setHabitGate(
  db: HabitDb,
  pkg: string,
  habitId: string | null,
): Promise<void> {
  if (habitId === null) {
    await db.run("DELETE FROM block_gate WHERE pkg = ?", pkg);
    return;
  }
  const habit = (await loadHabits(db)).find((h) => h.id === habitId);
  if (!habit || habit.archivedAt !== null) throw new Error("No such active Habit.");
  await db.run(
    "INSERT INTO block_gate (pkg, habit_id) VALUES (?, ?) ON CONFLICT(pkg) DO UPDATE SET habit_id = excluded.habit_id",
    pkg,
    habitId,
  );
}

/** The next local midnight after [now]. */
export function nextLocalMidnight(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/**
 * One `wire.habitGate` line per gating Habit, for the service. A gate is left out when its Block is
 * gone, its Habit is archived, or the Habit is not scheduled today (it could not be cleared). A Habit
 * logged today clears its gate until the next local midnight.
 */
export async function habitGateLines(db: HabitDb, now: number): Promise<string[]> {
  const gates = await loadHabitGates(db);
  if (gates.length === 0) return [];
  const blocked = new Set(
    ((await db.all("SELECT pkg FROM block")) as { pkg: string }[]).map((r) => r.pkg),
  );
  const habits = await loadHabits(db);
  const logs = await loadHabitLogs(db);
  const today = dayOf(now);
  const byHabit = new Map<string, string[]>();
  for (const g of gates) {
    const habit = habits.find((h) => h.id === g.habitId);
    if (!habit || habit.archivedAt !== null || !isScheduledOn(habit, today)) continue;
    if (!blocked.has(g.pkg)) continue;
    byHabit.set(g.habitId, [...(byHabit.get(g.habitId) ?? []), g.pkg]);
  }
  const cleared = nextLocalMidnight(now);
  return [...byHabit].map(([habitId, pkgs]) =>
    habitGate.encode({
      habitId,
      pkgs,
      clearedUntilMillis: isHabitDoneToday(logs, habitId, today) ? cleared : null,
    }),
  );
}

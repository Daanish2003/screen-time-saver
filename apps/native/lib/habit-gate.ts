import { loadHabitLogs, loadHabits } from "./habit-store";
import type { SqlDb } from "./db/sql-writer";
import { isActive, isHabitDoneToday, isScheduledOn } from "./habits";
import { dayOf, nextLocalMidnight } from "./usage";
import { habitGate } from "./wire";

/**
 * Habit gate (SPEC-v3 section 6): a Block (app or Site) locked until a Habit is done today. Stored in `block_gate`
 * (one row per target, pkg -> habit_id; pkg is a package name or a Site's domain); the service enforces it like an always-open Schedule that
 * clears once the Habit is logged. Payment mode and Exempt apps still override it.
 */
export interface HabitGateRow {
  pkg: string;
  habitId: string;
}

export async function loadHabitGates(db: SqlDb): Promise<HabitGateRow[]> {
  const rows = (await db.all("SELECT pkg, habit_id FROM block_gate ORDER BY pkg")) as {
    pkg: string;
    habit_id: string;
  }[];
  return rows.map((r) => ({ pkg: r.pkg, habitId: r.habit_id }));
}

/** Gates [pkg] on [habitId], or removes the gate when [habitId] is null. */
export async function setHabitGate(db: SqlDb, pkg: string, habitId: string | null): Promise<void> {
  if (habitId === null) {
    await db.run("DELETE FROM block_gate WHERE pkg = ?", pkg);
    return;
  }
  const habit = (await loadHabits(db)).find((h) => h.id === habitId);
  if (!habit || !isActive(habit)) throw new Error("No such active Habit.");
  await db.run(
    "INSERT INTO block_gate (pkg, habit_id) VALUES (?, ?) ON CONFLICT(pkg) DO UPDATE SET habit_id = excluded.habit_id",
    pkg,
    habitId,
  );
}

/**
 * One `wire.habitGate` line per gating Habit, for the service. A gate is left out when its Block is
 * gone, its Habit is archived, or the Habit is not scheduled today (it could not be cleared). A Habit
 * logged today clears its gate until the next local midnight.
 */
export async function habitGateLines(db: SqlDb, now: number): Promise<string[]> {
  const gates = await loadHabitGates(db);
  if (gates.length === 0) return [];
  // The gate key is a Block's package name or a Site's domain; both name one thing that can be blocked.
  const blocked = new Set([
    ...((await db.all("SELECT pkg FROM block")) as { pkg: string }[]).map((r) => r.pkg),
    ...((await db.all("SELECT domain FROM site")) as { domain: string }[]).map((r) => r.domain),
  ]);
  const habits = new Map((await loadHabits(db)).map((h) => [h.id, h]));
  const logs = await loadHabitLogs(db);
  const today = dayOf(now);
  const byHabit = new Map<string, string[]>();
  for (const g of gates) {
    const habit = habits.get(g.habitId);
    if (!habit || !isActive(habit) || !isScheduledOn(habit, today)) continue;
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

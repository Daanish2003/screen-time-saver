/** Pure Today decisions: which Habit is the hero, which Mo events a log raises, XP shown. */
import { EVENT_AWARDS } from "./progress-events";
import type { HabitLevel } from "./habits";
import type { MoEvent } from "./mo-line";
import type { TodayHabit } from "./use-habits-data";

/** Habits still due today and not skipped on this screen. */
export function dueHabits(today: TodayHabit[], skipped: string[]): TodayHabit[] {
  return today.filter((t) => !t.status.doneToday && !skipped.includes(t.habit.id));
}

/**
 * The single hero. The daily plan (when on) puts its picks first; otherwise the stack's next
 * Habit, otherwise the first due one.
 */
export function pickHero(
  due: TodayHabit[],
  planned: string[],
  next: { habit: { id: string } } | null,
): TodayHabit | null {
  const plannedDue = planned
    .map((id) => due.find((t) => t.habit.id === id))
    .find((t): t is TodayHabit => !!t);
  return plannedDue ?? (next && due.find((t) => t.habit.id === next.habit.id)) ?? due[0] ?? null;
}

/** Mo events raised by logging [t]: finishing Next up, or recovering after a miss. */
export function logEvents(t: TodayHabit | undefined, heroId: string | undefined): MoEvent[] {
  const events: MoEvent[] = [];
  if (t && heroId === t.habit.id) events.push("next-up");
  if (t?.status.recovery === "recover") events.push("recovered");
  return events;
}

export function xpMessage(level: HabitLevel): string {
  const xp = level === "starter" ? EVENT_AWARDS.habitStarter.xp : EVENT_AWARDS.habitFull.xp;
  return `+${xp} XP`;
}

/** Gratitude and the evening review are answered first: answering logs the Habit. */
export function answersFirst(promptSets: Record<string, string>, id: string): boolean {
  return promptSets[id] === "gratitude" || promptSets[id] === "evening-review";
}

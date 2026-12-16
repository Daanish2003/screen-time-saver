/**
 * Habits (SPEC-v3 section 4): the Habit and Habit log shapes, never-miss-twice, the due list in
 * Habit-stack order, and the creation rules (7 active Habits, stacks of at most 3). Pure; the
 * database side lives in ./habit-store and ./db/habits.
 */
import { JOURNAL_HABIT_ID } from "./journal";
import { addDays } from "./progress";

export const MAX_ACTIVE_HABITS = 7;
export const MAX_STACK = 3;
/** The Starter version is enforced by wording, not a timer: a short sentence only. */
export const MAX_STARTER_LENGTH = 80;

export type HabitCue =
  | { kind: "none" }
  | { kind: "time"; time: string } // "HH:MM", 24h
  | { kind: "place"; place: string }
  | { kind: "after"; habitId: string };

export type HabitLevel = "starter" | "full";

export interface Habit {
  id: string;
  name: string;
  identityId: number;
  /** The Area it belongs to (SPEC-v4); Habits made before v4 are in "mind". */
  areaId: string;
  cue: HabitCue;
  /** The 2-minute form of the Habit. */
  starter: string;
  full: string;
  /** ISO weekdays the Habit is scheduled on, e.g. "12345" (1 = Monday ... 7 = Sunday). */
  activeDays: string;
  reward: string | null;
  archivedAt: number | null;
  createdAt: number;
}

export interface HabitLog {
  habitId: string;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  level: HabitLevel;
  loggedAt: number;
}

export const RECOVERY_PROMPT =
  "Missed yesterday. Do the Starter version today to keep your streak.";

/** An active (not archived) Habit. */
export const isActive = (h: Habit) => h.archivedAt === null;

/** ISO weekday (1 = Monday ... 7 = Sunday) of a YYYY-MM-DD day. */
export function isoWeekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export const isScheduledOn = (h: Habit, day: string) =>
  h.activeDays.includes(String(isoWeekday(day)));

// ---- status --------------------------------------------------------------------------------------

export interface HabitStatus {
  doneToday: boolean;
  /** Level it was logged at today, when done. */
  level: HabitLevel | null;
  /** Days done in a row with never-miss-twice; only scheduled days can be missed. */
  streak: number;
  /** "recover": one scheduled day missed and the streak is alive; "none" otherwise. */
  recovery: "none" | "recover";
  recoveryPrompt: string | null;
}

/**
 * Same rule as sourceStreak (progress-events): one missed day does not break the streak, a second
 * miss in a row does, and today not done yet is no miss. Days a Habit is not scheduled on are skipped.
 */
export function habitStatus(habit: Habit, logs: HabitLog[], today: string): HabitStatus {
  const mine = logs.filter((l) => l.habitId === habit.id);
  const byDay = new Map(mine.map((l) => [l.day, l]));
  const todayLog = byDay.get(today) ?? null;
  let streak = 0;
  if (mine.length > 0) {
    const earliest = mine.map((l) => l.day).sort()[0];
    let misses = 0;
    for (let d = today; d >= earliest; d = addDays(d, -1)) {
      if (byDay.has(d)) {
        streak++;
        misses = 0;
      } else if (d !== today && isScheduledOn(habit, d) && ++misses >= 2) {
        break;
      }
    }
  }
  let recovery: HabitStatus["recovery"] = "none";
  if (!todayLog && streak > 0 && isScheduledOn(habit, today)) {
    let d = addDays(today, -1);
    while (!isScheduledOn(habit, d)) d = addDays(d, -1);
    if (!byDay.has(d)) recovery = "recover";
  }
  return {
    doneToday: !!todayLog,
    level: todayLog?.level ?? null,
    streak,
    recovery,
    recoveryPrompt: recovery === "recover" ? RECOVERY_PROMPT : null,
  };
}

// ---- ordering and the due list -------------------------------------------------------------------

function sortKey(h: Habit): string {
  // Timed Cues first by time, then the rest by creation.
  return h.cue.kind === "time" ? `0|${h.cue.time}` : "1|";
}

/** Active Habits in stack order: roots by Cue time, each followed by the Habits that follow it. */
export function orderedHabits(habits: Habit[]): Habit[] {
  const active = habits.filter(isActive);
  const ids = new Set(active.map((h) => h.id));
  const followers = new Map<string, Habit[]>();
  const roots: Habit[] = [];
  for (const h of active) {
    if (h.cue.kind === "after" && ids.has(h.cue.habitId)) {
      followers.set(h.cue.habitId, [...(followers.get(h.cue.habitId) ?? []), h]);
    } else {
      roots.push(h);
    }
  }
  const cmp = (a: Habit, b: Habit) =>
    sortKey(a).localeCompare(sortKey(b)) || a.createdAt - b.createdAt || a.id.localeCompare(b.id);
  const out: Habit[] = [];
  const seen = new Set<string>();
  const visit = (h: Habit) => {
    if (seen.has(h.id)) return;
    seen.add(h.id);
    out.push(h);
    for (const f of (followers.get(h.id) ?? []).sort(cmp)) visit(f);
  };
  for (const r of roots.sort(cmp)) visit(r);
  return out;
}

/** Today's Habits in stack order, with each one's done state: the Today checklist. */
export function todaysHabits(
  habits: Habit[],
  logs: HabitLog[],
  today: string,
): { habit: Habit; status: HabitStatus }[] {
  return orderedHabits(habits)
    .filter((h) => isScheduledOn(h, today))
    .map((habit) => ({ habit, status: habitStatus(habit, logs, today) }));
}

/** Habits still to do today, in stack order. */
export function dueHabits(habits: Habit[], logs: HabitLog[], today: string): Habit[] {
  return todaysHabits(habits, logs, today)
    .filter((t) => !t.status.doneToday)
    .map((t) => t.habit);
}

/** The next due Habit (its `starter` is the Starter version to offer), or null when all done. */
export function nextDueHabit(habits: Habit[], logs: HabitLog[], today: string): Habit | null {
  return dueHabits(habits, logs, today)[0] ?? null;
}

/** Where "Do my Starter version" goes: the next due Habit, or Today when nothing is due. */
export const starterHref = (habit: Pick<Habit, "id"> | null): string =>
  habit ? `/habit/${habit.id}` : "/";

/** Is Habit [id] done today? */
export function isHabitDoneToday(logs: HabitLog[], id: string, today: string): boolean {
  return logs.some((l) => l.habitId === id && l.day === today);
}

/** The Habit stacked right after [id] and still due, to surface as the next card. */
export function nextInStack(
  habits: Habit[],
  logs: HabitLog[],
  id: string,
  today: string,
): Habit | null {
  return (
    dueHabits(habits, logs, today).find((h) => h.cue.kind === "after" && h.cue.habitId === id) ??
    null
  );
}

// ---- rules ---------------------------------------------------------------------------------------

export interface HabitInput {
  name: string;
  starter: string;
  full: string;
  activeDays: string;
  cue: HabitCue;
  /** Area id; new Habits default to Mind. Moving later uses area-store.moveHabit. */
  areaId?: string;
}

/**
 * Why a Habit cannot be saved, or null. [editingId] is the Habit being edited (null when new): it
 * does not count against the cap and its own Cue is ignored when checking stacks.
 */
export function validateHabit(
  input: HabitInput,
  existing: Habit[],
  editingId: string | null,
): string | null {
  if (!input.name.trim()) return "Give the Habit a name.";
  if (!input.starter.trim()) return "Write a Starter version: the 2-minute form of this Habit.";
  if (input.starter.trim().length > MAX_STARTER_LENGTH) {
    return "Keep the Starter version short: something you can do in 2 minutes.";
  }
  if (!input.activeDays || !/^[1-7]+$/.test(input.activeDays)) return "Pick at least one day.";
  const others = existing.filter((h) => isActive(h) && h.id !== editingId);
  const capped = others.filter((h) => h.id !== JOURNAL_HABIT_ID);
  if (editingId === null || existing.find((h) => h.id === editingId)?.archivedAt != null) {
    if (capped.length >= MAX_ACTIVE_HABITS) {
      return `You can have at most ${MAX_ACTIVE_HABITS} active Habits. Archive one first.`;
    }
  }
  if (input.cue.kind === "after") {
    const targetId = input.cue.habitId;
    const byId = new Map(others.map((h) => [h.id, h]));
    if (!byId.has(targetId)) return "Pick an active Habit to go after.";
    if (editingId !== null && targetId === editingId) return "A Habit cannot follow itself.";
    if (others.some((h) => h.cue.kind === "after" && h.cue.habitId === targetId)) {
      return "Another Habit already follows that one.";
    }
    // Walk up the chain from the target.
    let up = 0;
    for (let cur = byId.get(targetId); cur;) {
      up++;
      if (cur.id === editingId) return "That Cue would loop back to this Habit.";
      cur = cur.cue.kind === "after" ? byId.get(cur.cue.habitId) : undefined;
      if (up > MAX_ACTIVE_HABITS) return "That Cue would loop back to this Habit.";
    }
    // Followers hanging below the edited Habit lengthen the stack too.
    let down = 0;
    if (editingId !== null) {
      for (let cur = editingId; ;) {
        const f = others.find((h) => h.cue.kind === "after" && h.cue.habitId === cur);
        if (!f) break;
        if (f.id === targetId) return "That Cue would loop back to this Habit.";
        down++;
        cur = f.id;
      }
    }
    if (up + 1 + down > MAX_STACK) return `A stack holds at most ${MAX_STACK} Habits.`;
  }
  return null;
}

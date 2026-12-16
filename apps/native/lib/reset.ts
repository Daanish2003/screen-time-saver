/**
 * Reset program (SPEC-v3 section 5): pure vocabulary and rules. A fixed-length run in which the
 * owner cuts back chosen stimulation. A slip never ends the program. No health claims in any copy.
 * The database side lives in ./db/reset-store.
 */
import { addDays } from "./progress";

export const RESET_LENGTHS = [3, 7, 14] as const;
export type ResetLength = (typeof RESET_LENGTHS)[number];
export type ResetStatus = "active" | "completed" | "abandoned";
export type DayResult = "held" | "slipped";
export type UrgeOutcome = "resisted" | "gave_in";

export interface ResetProgram {
  id: string;
  length: ResetLength;
  /** Local date (YYYY-MM-DD) of day 1. */
  start: string;
  /** What to cut: a Blocker Group, or individual Blocks (packages). Rules are written by #77. */
  groupId: string | null;
  pkgs: string[];
  /** Site domains the program cuts (SPEC-v5). */
  sites: string[];
  scheduleId: string | null;
  /** "When I feel the urge I will..." (free text until Habits can be linked). */
  replacement: string | null;
  status: ResetStatus;
}

export interface ResetDay {
  date: string;
  result: DayResult;
}

export interface ProgramState {
  /** 1-based, capped at the length. */
  dayNumber: number;
  length: number;
  todayResult: DayResult | null;
  held: number;
  slipped: number;
  /** The length is reached: the last day is marked or has passed. Not "perfect". */
  complete: boolean;
}

/** Local date of day [n] (1-based). */
export const dayDate = (p: Pick<ResetProgram, "start">, n: number): string =>
  addDays(p.start, n - 1);

export function programState(
  p: Pick<ResetProgram, "start" | "length">,
  days: ResetDay[],
  today: string,
): ProgramState {
  const last = dayDate(p, p.length);
  let elapsed = 1;
  for (let d = p.start; d < today && elapsed < p.length; d = addDays(d, 1)) elapsed++;
  const inProgram = days.filter((d) => d.date >= p.start && d.date <= last);
  return {
    dayNumber: elapsed,
    length: p.length,
    todayResult: days.find((d) => d.date === today)?.result ?? null,
    held: inProgram.filter((d) => d.result === "held").length,
    slipped: inProgram.filter((d) => d.result === "slipped").length,
    complete: days.some((d) => d.date === last) || today > last,
  };
}

/** The replacement text for a Habit picked as "when I feel the urge I will...": its Starter version. */
export const habitReplacement = (h: { name: string; starter: string }): string =>
  `${h.starter} (${h.name}, Starter version)`;

export const PRESET_TRIGGERS = [
  "Boredom",
  "Stress",
  "Tired",
  "Lonely",
  "Waiting",
  "Habit",
  "Notification",
  "Before bed",
];

export const isIntensity = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 5;

/** Route of the Urge log; [pkg] pre-fills the blocked app (used by the block screen link). */
export const urgeHref = (pkg?: string): "/urge" | `/urge?pkg=${string}` =>
  pkg ? `/urge?pkg=${encodeURIComponent(pkg)}` : "/urge";

/** Kind copy; no shame, no health claims. */
export const RESET_COPY = {
  slipped: "That is okay. Tomorrow starts clean.",
  gaveIn: "Noted. Noticing it is the useful part.",
  resisted: "You rode it out.",
  completed: "Program complete. You showed up for it.",
} as const;

// ---- breathing step ----------------------------------------------------------------------------

export type BreathPhase = "INHALE" | "EXHALE";

/**
 * TypeScript port of the v2 block-screen BreathingStep (packages/rules-engine BreathingStep.kt):
 * same four-second phases and linear fill, so the Urge log breathes exactly like the block screen.
 * Pure and clock free; the caller passes the elapsed time.
 */
export class BreathingStep {
  static readonly PHASE_MILLIS = 4000;
  readonly totalMillis: number;

  constructor(totalSeconds: number) {
    this.totalMillis = Math.max(0, totalSeconds) * 1000;
  }

  isDone(elapsed: number): boolean {
    return elapsed >= this.totalMillis;
  }

  secondsLeft(elapsed: number): number {
    const left = Math.max(0, this.totalMillis - Math.max(0, elapsed));
    return Math.ceil(left / 1000);
  }

  phaseAt(elapsed: number): BreathPhase {
    return Math.floor(Math.max(0, elapsed) / BreathingStep.PHASE_MILLIS) % 2 === 0
      ? "INHALE"
      : "EXHALE";
  }

  /** 0 (empty) to 1 (full). */
  fillAt(elapsed: number): number {
    const within = (Math.max(0, elapsed) % BreathingStep.PHASE_MILLIS) / BreathingStep.PHASE_MILLIS;
    return this.phaseAt(elapsed) === "INHALE" ? within : 1 - within;
  }

  instruction(elapsed: number): string {
    if (this.isDone(elapsed)) return "How did it go?";
    return this.phaseAt(elapsed) === "INHALE" ? "Breathe in..." : "Breathe out...";
  }
}

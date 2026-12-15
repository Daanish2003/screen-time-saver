import type { Block } from "./groups";
import { pause, pauseRecord, schedule, type PausePeriodRow, type PauseState } from "./wire";

export interface ScheduleRow {
  id: string;
  /** ISO weekdays: 1 = Monday .. 7 = Sunday. */
  days: number[];
  /** Minutes since local midnight; an end before the start runs overnight. */
  startMin: number;
  endMin: number;
  /** The Schedule runs as a Focus Session or as Beast Mode. */
  mode: "FOCUS" | "BEAST";
  /** Exactly one of pkg / groupId is set. */
  pkg: string | null;
  groupId: string | null;
  enabled: boolean;
}

/** Lines mirrored to the service: one versioned JSON line per Schedule, Group members resolved. */
export function scheduleLines(schedules: ScheduleRow[], blocklist: Block[]): string[] {
  const lines: string[] = [];
  for (const s of schedules) {
    const pkgs = s.pkg
      ? [s.pkg]
      : blocklist.filter((b) => b.groupId === s.groupId).map((b) => b.pkg);
    if (pkgs.length === 0) continue;
    lines.push(
      schedule.encode({
        id: s.id,
        enabled: s.enabled,
        mode: s.mode,
        days: s.days,
        startMin: s.startMin,
        endMin: s.endMin,
        pkgs,
      }),
    );
  }
  return lines;
}

/** ISO weekday labels, Monday first (index = ISO weekday - 1). The one copy for every screen. */
export const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Stored form of a set of ISO weekdays: sorted digits, e.g. [5, 1, 3] to "135". */
export const daysToString = (days: number[]): string =>
  [...new Set(days)].sort((a, b) => a - b).join("");

/** ISO weekdays of a stored "135" string. */
export const daysFromString = (s: string): number[] =>
  s.split("").map(Number).filter(Number.isInteger);

export function describeDays(days: number[]): string {
  const sorted = daysToString(days);
  if (sorted === "1234567") return "Every day";
  if (sorted === "12345") return "Weekdays";
  if (sorted === "67") return "Weekends";
  return sorted
    .split("")
    .map((d) => WEEKDAY_NAMES[Number(d) - 1])
    .join(", ");
}

export function formatMinute(m: number): string {
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "22:30" to minutes since midnight, or null when it is not a time of day. */
export function parseMinute(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? h * 60 + m : null;
}

export function describeSchedule(s: ScheduleRow): string {
  const range = `${formatMinute(s.startMin)} to ${formatMinute(s.endMin)}`;
  const overnight = s.endMin < s.startMin ? " next day" : "";
  return `${describeDays(s.days)}, ${range}${overnight}`;
}

export type { PausePeriodRow, PauseState } from "./wire";

/** The service's open Pause (versioned JSON, or the old "<start> [until]"). */
export function parsePause(line: string | null): PauseState | null {
  return line ? pause.parse(line) : null;
}

/** A finished Pause period (versioned JSON, or the old "<start> <end>"). */
export const parsePauseRecord = (line: string): PausePeriodRow | null => pauseRecord.parse(line);

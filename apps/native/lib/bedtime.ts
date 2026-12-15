import type { Block } from "./groups";
import type { ScheduleRow } from "./schedules";

export type ScheduleInput = Omit<ScheduleRow, "id" | "enabled">;

export interface BedtimeWindow {
  days: number[];
  startMin: number;
  endMin: number;
}

/**
 * The Bedtime wind-down preset: Focus Session Schedules, every night, that block the whole
 * Blocklist. A Schedule targets one app or one Group, so the preset makes one per Group and
 * one per ungrouped app. Exempt apps are never on the Blocklist, and the rules engine keeps
 * them unblocked, so the preset does not touch them.
 */
export function bedtimePreset(
  blocklist: Block[],
  startMin = 22 * 60,
  endMin = 7 * 60,
): { schedules: ScheduleInput[]; window: BedtimeWindow } {
  const days = [1, 2, 3, 4, 5, 6, 7];
  const base = { days, startMin, endMin, mode: "FOCUS" as const };
  const groupIds = [...new Set(blocklist.map((b) => b.groupId).filter((g): g is string => !!g))];
  const schedules: ScheduleInput[] = [
    ...groupIds.map((groupId) => ({ ...base, pkg: null, groupId })),
    ...blocklist.filter((b) => !b.groupId).map((b) => ({ ...base, pkg: b.pkg, groupId: null })),
  ];
  return { schedules, window: { days, startMin, endMin } };
}

/** Whether `at` falls inside the window. An end before the start runs overnight, and the part
 * after midnight belongs to the day the window started. */
export function inWindow(w: BedtimeWindow, at: Date): boolean {
  const min = at.getHours() * 60 + at.getMinutes();
  const isoDay = ((at.getDay() + 6) % 7) + 1;
  const prevDay = ((isoDay + 5) % 7) + 1;
  if (w.startMin < w.endMin) return w.days.includes(isoDay) && min >= w.startMin && min < w.endMin;
  if (w.startMin === w.endMin) return false;
  return (
    (w.days.includes(isoDay) && min >= w.startMin) || (w.days.includes(prevDay) && min < w.endMin)
  );
}

/**
 * Quiet mode: while the bedtime window is open, notification level is "dimmed" (the app
 * should post its own notifications at the lowest importance); otherwise "normal". The window
 * is the one the Schedules enforce, so quiet mode starts and ends with the blocking.
 */
export function quietLevel(w: BedtimeWindow, at: Date): "dimmed" | "normal" {
  return inWindow(w, at) ? "dimmed" : "normal";
}

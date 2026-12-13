import type { Block } from "./groups";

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

/** Lines mirrored to the service: "id enabled MODE days start end pkg,pkg" with Group members resolved. */
export function scheduleLines(schedules: ScheduleRow[], blocklist: Block[]): string[] {
  const lines: string[] = [];
  for (const s of schedules) {
    const pkgs = s.pkg
      ? [s.pkg]
      : blocklist.filter((b) => b.groupId === s.groupId).map((b) => b.pkg);
    if (pkgs.length === 0) continue;
    const days = [...s.days].sort((a, b) => a - b).join("");
    lines.push(
      `${s.id} ${s.enabled ? 1 : 0} ${s.mode} ${days} ${s.startMin} ${s.endMin} ${pkgs.sort().join(",")}`,
    );
  }
  return lines;
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function describeDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b).join("");
  if (sorted === "1234567") return "Every day";
  if (sorted === "12345") return "Weekdays";
  if (sorted === "67") return "Weekends";
  return sorted
    .split("")
    .map((d) => DAY_NAMES[Number(d) - 1])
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

export interface PauseState {
  startMillis: number;
  untilMillis: number | null;
}

/** "<start> [until]" from the service while Pause mode is on. */
export function parsePause(line: string | null): PauseState | null {
  if (!line) return null;
  const [start, until] = line.trim().split(" ");
  const startMillis = Number(start);
  if (!Number.isFinite(startMillis) || start === "") return null;
  const untilMillis = until ? Number(until) : null;
  return { startMillis, untilMillis: Number.isFinite(untilMillis) ? untilMillis : null };
}

export interface PausePeriodRow {
  startMillis: number;
  endMillis: number;
}

/** "<start> <end>" for a finished Pause period. */
export function parsePauseRecord(line: string): PausePeriodRow | null {
  const p = line.trim().split(" ");
  if (p.length !== 2) return null;
  const startMillis = Number(p[0]);
  const endMillis = Number(p[1]);
  return Number.isFinite(startMillis) && Number.isFinite(endMillis)
    ? { startMillis, endMillis }
    : null;
}

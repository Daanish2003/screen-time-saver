/** A Stay: one continuous span in the foreground in one app, recorded by the service. */
export interface Stay {
  pkg: string;
  startMillis: number;
  endMillis: number;
}

/** Daily per-app total: foreground milliseconds (minutes = ms / 60000) and opens. */
export interface DailyUsage {
  day: string; // local date, YYYY-MM-DD
  pkg: string;
  ms: number;
  opens: number;
}

/** Parses the native queue line "<startMillis> <endMillis> <package>". */
export function parseStay(line: string): Stay | null {
  const parts = line.trim().split(" ");
  if (parts.length !== 3) return null;
  const startMillis = Number(parts[0]);
  const endMillis = Number(parts[1]);
  if (!Number.isInteger(startMillis) || !Number.isInteger(endMillis) || endMillis <= startMillis) {
    return null;
  }
  return { pkg: parts[2], startMillis, endMillis };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day of an instant, YYYY-MM-DD. */
export function dayOf(millis: number): string {
  const d = new Date(millis);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Rolls Stays into per-day, per-app totals. A Stay over midnight is split; its open counts on the day it began. */
export function rollStays(stays: Stay[]): DailyUsage[] {
  const rows = new Map<string, DailyUsage>();
  const add = (day: string, pkg: string, ms: number, opens: number) => {
    const key = `${day}|${pkg}`;
    const row = rows.get(key) ?? { day, pkg, ms: 0, opens: 0 };
    row.ms += ms;
    row.opens += opens;
    rows.set(key, row);
  };
  for (const s of stays) {
    let cursor = s.startMillis;
    let first = true;
    while (cursor < s.endMillis) {
      const d = new Date(cursor);
      const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const end = Math.min(s.endMillis, nextMidnight);
      add(dayOf(cursor), s.pkg, end - cursor, first ? 1 : 0);
      first = false;
      cursor = end;
    }
  }
  return [...rows.values()];
}

/**
 * Today's service totals can miss time (service off, killed) so UsageStats wins when larger;
 * the service is the only source of opens. Other days are untouched.
 */
export function reconcileWithUsageStats(
  rows: DailyUsage[],
  usageStatsMs: Record<string, number>,
  today: string,
): DailyUsage[] {
  const out = rows.map((r) => ({ ...r }));
  for (const [pkg, ms] of Object.entries(usageStatsMs)) {
    if (ms <= 0) continue;
    const row = out.find((r) => r.day === today && r.pkg === pkg);
    if (row) row.ms = Math.max(row.ms, ms);
    else out.push({ day: today, pkg, ms, opens: 0 });
  }
  return out;
}

/** Milliseconds in a minute; the one shared copy. */
export const MIN = 60_000;
export const minutes = (ms: number) => Math.round(ms / MIN);

/** "2h 05m" / "42m" */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  return h > 0 ? `${h}h ${pad(min % 60)}m` : `${min}m`;
}

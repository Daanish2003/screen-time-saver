import Blocker from "../../modules/blocker";
import { drainQueue } from "../drain";
import { dayOf, reconcileWithUsageStats, rollStays, type DailyUsage } from "../usage";
import { stay } from "../wire";
import { getDb, transaction } from "./index";

const NINETY_DAYS = 90 * 24 * 3600 * 1000;

async function replaceDays(rows: DailyUsage[]) {
  const db = await getDb();
  for (const r of rows) {
    await db.runAsync(
      "INSERT OR REPLACE INTO daily_usage (day, pkg, ms, opens) VALUES (?, ?, ?, ?)",
      r.day,
      r.pkg,
      Math.round(r.ms),
      r.opens,
    );
  }
}

/** Native Stay queue -> stay table -> daily per-app totals. Idempotent if interrupted. */
export async function rollNativeStays(): Promise<number> {
  const db = await getDb();
  const stays = await drainQueue({
    read: () => Blocker.getStays(),
    remove: (n) => Blocker.removeStays(n),
    parse: stay.parse,
    transaction,
    insert: async (s) => {
      await db.runAsync(
        "INSERT OR IGNORE INTO stay (start_millis, end_millis, pkg) VALUES (?, ?, ?)",
        s.startMillis,
        s.endMillis,
        s.pkg,
      );
    },
  });
  if (stays.length > 0) {
    const days = new Set(rollStays(stays).map((r) => r.day));
    const first = new Date(`${[...days].sort()[0]}T00:00:00`).getTime();
    const all = await db.getAllAsync<{ start_millis: number; end_millis: number; pkg: string }>(
      "SELECT * FROM stay WHERE end_millis > ?",
      first,
    );
    const rolled = rollStays(
      all.map((r) => ({ pkg: r.pkg, startMillis: r.start_millis, endMillis: r.end_millis })),
    ).filter((r) => days.has(r.day));
    await replaceDays(rolled);
  }
  await db.runAsync("DELETE FROM stay WHERE end_millis < ?", Date.now() - NINETY_DAYS);
  return stays.length;
}

/** Today's totals, reconciled with UsageStats on open. */
export async function todayUsage(now = Date.now()): Promise<DailyUsage[]> {
  await rollNativeStays();
  const db = await getDb();
  const today = dayOf(now);
  const rows = await db.getAllAsync<DailyUsage>(
    "SELECT day, pkg, ms, opens FROM daily_usage WHERE day = ?",
    today,
  );
  let stats: Record<string, number> = {};
  try {
    stats = Blocker.getUsageTodayMs();
  } catch {
    // Usage access missing: keep the service's own counters.
  }
  const merged = reconcileWithUsageStats(rows, stats, today).filter((r) => r.day === today);
  await replaceDays(merged);
  return merged;
}

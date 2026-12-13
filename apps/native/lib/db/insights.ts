import { nativeGapStore } from "../health-runtime";
import { buildInsights, INSIGHT_DAYS, type Insights } from "../insights";
import { addDays } from "../progress";
import { dayOf, type DailyUsage } from "../usage";
import { drainNativeEvents, getDb, recentBlockEvents } from "./index";
import { todayUsage } from "./usage";

/** Loads the stored facts for the last 7 days and aggregates them. Add new sources (Nudges) here. */
export async function loadInsights(now = Date.now()): Promise<Insights> {
  await todayUsage(now).catch(() => []);
  await drainNativeEvents().catch(() => 0);
  const db = await getDb();
  const since = addDays(dayOf(now), -(INSIGHT_DAYS - 1));
  const usage = await db.getAllAsync<DailyUsage>(
    "SELECT day, pkg, ms, opens FROM daily_usage WHERE day >= ?",
    since,
  );
  const events = await recentBlockEvents(5000);
  return buildInsights({ now, usage, events, gaps: nativeGapStore().list() });
}

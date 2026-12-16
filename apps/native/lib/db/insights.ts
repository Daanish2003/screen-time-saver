import { nativeGapStore } from "../health-runtime";
import { loadExemptMap } from "./exempt-store";
import { buildInsights, INSIGHT_DAYS, type Insights } from "../insights";
import { addDays } from "../progress";
import { dayOf, type DailyUsage } from "../usage";
import { drainNativeEvents, getDb, recentBlockEvents } from "./index";
import { todayUsage } from "./usage";
import { reporter } from "../log";
import { loadHabitLogs, loadHabits } from "../habit-store";
import { buildHabitResetInsights, type HabitResetInsights } from "../habit-reset-insights";
import { allProgressEvents } from "./progress-events";
import { recentUrges } from "./reset-store";
import { loadSites } from "./rules";
import { sqlDb } from "./sql-writer";

/** Loads the stored facts for the last 7 days and aggregates them. Add new sources (Nudges) here. */
export async function loadInsights(now = Date.now()): Promise<Insights> {
  await todayUsage(now).catch((e) => {
    reporter("insights")(e);
    return [];
  });
  await drainNativeEvents().catch((e) => {
    reporter("insights")(e);
    return 0;
  });
  const db = await getDb();
  const since = addDays(dayOf(now), -(INSIGHT_DAYS - 1));
  const usage = await db.getAllAsync<DailyUsage>(
    "SELECT day, pkg, ms, opens FROM daily_usage WHERE day >= ?",
    since,
  );
  const events = await recentBlockEvents(5000);
  return buildInsights({
    now,
    usage,
    events,
    gaps: nativeGapStore().list(),
    exempt: await loadExemptMap(),
    sites: await loadSites(),
    urges: await recentUrges(sqlDb(db), 5000),
  });
}

/** Habits and Reset sections (SPEC-v3 section 6, item 5), from the Habit, Urge and event tables. */
export async function loadHabitResetInsights(now = Date.now()): Promise<HabitResetInsights> {
  const db = await getDb();
  const reader = sqlDb(db);
  return buildHabitResetInsights({
    now,
    habits: await loadHabits(reader),
    logs: await loadHabitLogs(reader),
    events: await allProgressEvents(),
    urges: await recentUrges(reader, 5000),
  });
}

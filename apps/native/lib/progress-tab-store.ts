/**
 * Everything the Progress tab and the player strips need in one read (SPEC-v4 sections 8 to 10):
 * the Life wheel, active Goals, Measurement trends, the cross-Area card, Rank, Area Stats and the
 * recovery quest. Read-only; it never writes.
 */
import { loadAreas } from "./area-store";
import type { SqlDb } from "./db/sql-writer";
import { loadGoals, type Goal } from "./goal-store";
import { loadHabits } from "./habit-store";
import { isActive } from "./habits";
import { loadWheel, monthOf, type WheelRow } from "./life-wheel-store";
import { loadMeasurementEntries, loadMeasurements } from "./measurement-store";
import { loadMoodTrend } from "./mood-store";
import { addDays, levelForXp } from "./progress";
import {
  areaStats,
  earnedAwards,
  loadProgressEvents,
  recoveryQuest,
  type RecoveryQuest,
} from "./progress-events";
import { crossAreaCard, trendLine } from "./progress-tab";
import { rankForLevel, type Rank } from "./rank";
import { dayOf } from "./usage";

export interface TrendCard {
  habitId: string;
  name: string;
  areaId: string;
  line: string;
}

export interface AreaStat {
  areaId: string;
  name: string;
  value: number;
}

export interface ProgressTab {
  wheel: WheelRow[];
  goals: Goal[];
  trends: TrendCard[];
  cross: string | null;
  rank: Rank;
  level: number;
  stats: AreaStat[];
  recovery: RecoveryQuest | null;
}

const CROSS_WINDOW_DAYS = 30;

export async function loadProgressTab(db: SqlDb, now: number): Promise<ProgressTab> {
  const today = dayOf(now);
  const events = await loadProgressEvents(db);
  const xp = earnedAwards(events).reduce((s, a) => s + a.xp, 0);
  const level = levelForXp(xp).level;
  const stats = areaStats(events);
  const areas = (await loadAreas(db)).filter((a) => !a.hidden);
  const habits = (await loadHabits(db)).filter(isActive);
  const entries = await loadMeasurementEntries(db);
  const trends: TrendCard[] = [];
  for (const m of await loadMeasurements(db)) {
    const h = habits.find((x) => x.id === m.habitId);
    const line = h ? trendLine(m, entries, today) : null;
    if (h && line) trends.push({ habitId: h.id, name: h.name, areaId: h.areaId, line });
  }
  const days = Array.from({ length: CROSS_WINDOW_DAYS }, (_, i) =>
    addDays(today, i - CROSS_WINDOW_DAYS + 1),
  );
  return {
    wheel: await loadWheel(db, monthOf(today)),
    goals: (await loadGoals(db)).filter((g) => g.status === "active"),
    trends,
    cross: crossAreaCard((await loadMoodTrend(db, days)).rows),
    rank: rankForLevel(level),
    level,
    stats: areas.map((a) => ({ areaId: a.id, name: a.name, value: stats[a.id] ?? 0 })),
    recovery: recoveryQuest(events, today),
  };
}

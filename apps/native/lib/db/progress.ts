import { reporter } from "../log";
import Blocker from "../../modules/blocker";
import { insertAward, rowToAward, type AwardRow } from "../awards";
import { habitStatus } from "../habits";
import { loadHabitLogs, loadHabits } from "../habit-store";
import { evaluateProgress, type LimitTarget, type ProgressResult } from "../progress";
import { dayOf, type DailyUsage } from "../usage";
import { newId } from "../uuid";
import { buildWidgetSummary, encodeWidgetSummary } from "../widget";
import { UPSERT_BOSS_SQL } from "./boss-sql";
import { drainSessionOutcomes, recentSessions } from "./focus";
import { drainNativeNudges, getDb } from "./index";
import { loadPausePeriods } from "./pause";
import { loadLimits, loadRules } from "./rules";
import { sqlDb } from "./sql-writer";
import { todayUsage } from "./usage";

async function limitTargets(): Promise<LimitTarget[]> {
  const [limits, { blocklist }] = await Promise.all([loadLimits(), loadRules()]);
  return limits
    .map((l) => ({
      kind: l.kind,
      value: l.value,
      pkgs: l.pkg ? [l.pkg] : blocklist.filter((b) => b.groupId === l.groupId).map((b) => b.pkg),
    }))
    .filter((l) => l.pkgs.length > 0);
}

/** First day this app saw (stored once), so Streaks cannot reach back before tracking began. */
function firstDay(now: number): string {
  let v = Blocker.getItem("progress_first_day");
  if (!v) {
    v = dayOf(now);
    Blocker.setItem("progress_first_day", v);
  }
  return v;
}

/** Reads everything, appends new Awards and Badges, mirrors the Streak to the block screen. */
export async function refreshProgress(now = Date.now()): Promise<ProgressResult> {
  await drainSessionOutcomes().catch((e) => {
    reporter("progress")(e);
    return 0;
  });
  await drainNativeNudges().catch((e) => {
    reporter("progress")(e);
    return 0;
  });
  await todayUsage(now).catch((e) => {
    reporter("progress")(e);
    return [];
  });
  const db = await getDb();
  const [limits, sessions, pausePeriods, usage, awards, badges] = await Promise.all([
    limitTargets(),
    recentSessions(10_000),
    loadPausePeriods(),
    db.getAllAsync<DailyUsage>("SELECT day, pkg, ms, opens FROM daily_usage"),
    db.getAllAsync<AwardRow>("SELECT * FROM award ORDER BY at_millis"),
    db.getAllAsync<{ badge_id: string }>("SELECT badge_id FROM badge_unlocked"),
  ]);
  const sql = sqlDb(db);
  const [habits, habitLogs] = [await loadHabits(sql), await loadHabitLogs(sql)];
  const today = dayOf(now);
  const bestStreak = Math.max(0, ...habits.map((h) => habitStatus(h, habitLogs, today).streak));
  const result = evaluateProgress({
    now,
    firstDay: firstDay(now),
    limits,
    usage,
    sessions,
    pausePeriods,
    awards: awards.map(rowToAward),
    unlockedBadges: badges.map((b) => b.badge_id),
    habits: { bestStreak, logged: habitLogs.length },
  });
  const writer = sqlDb(db);
  for (const a of result.newAwards) {
    await insertAward(writer, { id: newId(), atMillis: now, ...a });
  }
  for (const b of result.newBadges) {
    await db.runAsync(
      "INSERT OR IGNORE INTO badge_unlocked (badge_id, at_millis) VALUES (?, ?)",
      b,
      now,
    );
  }
  await db.runAsync(
    UPSERT_BOSS_SQL,
    newId(),
    result.boss.week,
    result.boss.bossId,
    result.boss.progress,
    result.boss.target,
    result.boss.defeated ? now : null,
    now,
  );
  Blocker.setStreak(result.streak);
  try {
    // Mirror the summary to the home screen widget (which redraws at once).
    const today = dayOf(now);
    Blocker.setWidgetSummary(
      encodeWidgetSummary(
        buildWidgetSummary({
          streak: result.streak,
          xp: result.xp,
          today: usage.filter((r) => r.day === today),
          now,
        }),
      ),
    );
  } catch (e) {
    reporter("progress")(e);
  }
  return result;
}

export async function unlockedBadgeIds(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ badge_id: string }>("SELECT badge_id FROM badge_unlocked");
  return rows.map((r) => r.badge_id);
}

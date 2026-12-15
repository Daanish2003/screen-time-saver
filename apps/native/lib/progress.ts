/**
 * Progress: Awards, Level, Streak, Quests and Badges. Pure functions; the clock is injected as
 * `input.now`. Quest progress, the Streak and Level are derived from stored facts (usage, Focus
 * Sessions, Pause periods, the Award ledger); only Awards and unlocked Badges are written.
 */
import { AWARD_BACKFILL_DAYS, daySourceId, type Award, type NewAward } from "./awards";
import { evaluateBoss, type BossStatus } from "./boss";
import type { SessionRecordRow } from "./focus";
import { freezeTokens, planFreezes } from "./freeze";
import { dayOf, MIN, type DailyUsage } from "./usage";

/** A Limit with Group members already resolved to packages. */
export interface LimitTarget {
  kind: "minutes" | "opens";
  value: number;
  pkgs: string[];
}

/** A recorded span of Pause mode; endMillis null means still on. Supplied by the Pause ticket. */
export interface PausePeriod {
  startMillis: number;
  endMillis: number | null;
}

export interface ProgressInput {
  now: number;
  /** First day the app has data for; earlier days cannot count toward a Streak. */
  firstDay: string;
  limits: LimitTarget[];
  usage: DailyUsage[];
  sessions: SessionRecordRow[];
  pausePeriods: PausePeriod[];
  awards: Award[];
  unlockedBadges: string[];
  /** Habit facts for Habit Badges: the longest current Habit streak and the Habit logs made. */
  habits?: { bestStreak: number; logged: number };
}

/** Badge unlocked when a Reset program completes (stored by the Reset store). */
export const RESET_BADGE_ID = "reset-complete";
/** Badge unlocked when a Goal is finished (stored by the Goal store). */
export const GOAL_BADGE_ID = "goal-finished";

export type { Award, NewAward };

// ---- dates -------------------------------------------------------------------------------------

function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return dayOf(d.getTime());
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  return addDays(day, -((parseDay(day).getDay() + 6) % 7));
}

// ---- Level -------------------------------------------------------------------------------------

/** Level n starts at 100 * (n - 1)^2 XP: 100, 400, 900, 1600... */
export function levelForXp(xp: number): { level: number; intoLevel: number; forNext: number } {
  const x = Math.max(0, xp);
  const level = Math.floor(Math.sqrt(x / 100)) + 1;
  const start = 100 * (level - 1) ** 2;
  return { level, intoLevel: x - start, forNext: 100 * level ** 2 - start };
}

export function totals(awards: Award[]): { xp: number; points: number } {
  return awards.reduce((t, a) => ({ xp: t.xp + a.xp, points: t.points + a.points }), {
    xp: 0,
    points: 0,
  });
}

// ---- Limits, Pause, Streak ---------------------------------------------------------------------

/** Whether a day stayed under every Limit (reaching a minutes Limit exactly is not under, as in the rules engine). With no Limits there is nothing to be under. */
export function daysUnderLimits(
  limits: LimitTarget[],
  usage: DailyUsage[],
): (day: string) => boolean {
  return (day) => {
    if (limits.length === 0) return false;
    return limits.every((l) => {
      const rows = usage.filter((u) => u.day === day && l.pkgs.includes(u.pkg));
      if (l.kind === "minutes") return rows.reduce((s, r) => s + r.ms, 0) < l.value * MIN; // engine blocks at used >= limit
      return rows.reduce((s, r) => s + r.opens, 0) <= l.value;
    });
  };
}

/** Every calendar day a Pause period touches (open-ended ones run to now). */
export function pausedDays(periods: PausePeriod[], now: number): Set<string> {
  const days = new Set<string>();
  for (const p of periods) {
    const last = dayOf(Math.min(p.endMillis ?? now, now));
    for (let d = dayOf(p.startMillis); d <= last; d = addDays(d, 1)) days.add(d);
  }
  return days;
}

/**
 * Consecutive days under every Limit, ending today (today counts while still under). Paused days
 * are skipped: they neither extend nor break the Streak.
 */
export function currentStreak(a: {
  today: string;
  firstDay: string;
  isUnder: (day: string) => boolean;
  paused: Set<string>;
}): number {
  let count = 0;
  for (let d = a.today; d >= a.firstDay; d = addDays(d, -1)) {
    if (a.paused.has(d)) continue;
    if (!a.isUnder(d)) break;
    count++;
  }
  return count;
}

// ---- Quests and Badges -------------------------------------------------------------------------

interface Facts {
  today: string;
  week: string;
  completed: SessionRecordRow[];
  isUnder: (day: string) => boolean;
  paused: Set<string>;
  firstDay: string;
}

export interface QuestDef {
  id: string;
  title: string;
  period: "daily" | "weekly";
  target: number;
  unit: string;
  xp: number;
  points: number;
  progress: (f: Facts) => number;
}

const sessionDay = (s: SessionRecordRow) => dayOf(s.startMillis);
const focusMinutes = (rows: SessionRecordRow[]) =>
  Math.floor(rows.reduce((s, r) => s + r.actualMillis, 0) / MIN);
const today = (f: Facts) => f.completed.filter((s) => sessionDay(s) === f.today);
const thisWeek = (f: Facts) => f.completed.filter((s) => sessionDay(s) >= f.week);

export const QUESTS: QuestDef[] = [
  {
    id: "daily-focus-session",
    title: "Finish a Focus Session",
    period: "daily",
    target: 1,
    unit: "session",
    xp: 15,
    points: 10,
    progress: (f) => today(f).length,
  },
  {
    id: "daily-focus-30",
    title: "Focus for 30 minutes",
    period: "daily",
    target: 30,
    unit: "min",
    xp: 20,
    points: 10,
    progress: (f) => focusMinutes(today(f)),
  },
  {
    id: "weekly-focus-5",
    title: "Finish 5 Focus Sessions",
    period: "weekly",
    target: 5,
    unit: "sessions",
    xp: 50,
    points: 30,
    progress: (f) => thisWeek(f).length,
  },
  {
    id: "weekly-focus-150",
    title: "Focus for 150 minutes",
    period: "weekly",
    target: 150,
    unit: "min",
    xp: 40,
    points: 25,
    progress: (f) => focusMinutes(thisWeek(f)),
  },
  {
    id: "weekly-under-limits-5",
    title: "Stay under every Limit for 5 days",
    period: "weekly",
    target: 5,
    unit: "days",
    xp: 60,
    points: 40,
    progress: (f) => {
      let n = 0;
      for (let d = f.week < f.firstDay ? f.firstDay : f.week; d < f.today; d = addDays(d, 1)) {
        if (!f.paused.has(d) && f.isUnder(d)) n++;
      }
      return n;
    },
  },
];

interface BadgeStats {
  sessions: number;
  longestSessionMin: number;
  beastCompleted: boolean;
  streak: number;
  level: number;
  questsDone: number;
  habitStreak: number;
  habitsLogged: number;
  resetCompleted: boolean;
  goalFinished: boolean;
}

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  earned: (s: BadgeStats) => boolean;
}

export const BADGES: BadgeDef[] = [
  {
    id: "first-focus",
    title: "First Focus",
    description: "Finish a Focus Session",
    earned: (s) => s.sessions >= 1,
  },
  {
    id: "focus-5",
    title: "Getting Focused",
    description: "Finish 5 Focus Sessions",
    earned: (s) => s.sessions >= 5,
  },
  {
    id: "focus-25",
    title: "Deep Worker",
    description: "Finish 25 Focus Sessions",
    earned: (s) => s.sessions >= 25,
  },
  {
    id: "long-session",
    title: "Hour of Power",
    description: "Finish a 60 minute Focus Session",
    earned: (s) => s.longestSessionMin >= 60,
  },
  {
    id: "beast-finisher",
    title: "Beast Tamer",
    description: "Finish a Beast Mode session",
    earned: (s) => s.beastCompleted,
  },
  { id: "streak-3", title: "On a Roll", description: "3 day Streak", earned: (s) => s.streak >= 3 },
  {
    id: "streak-7",
    title: "Week Warrior",
    description: "7 day Streak",
    earned: (s) => s.streak >= 7,
  },
  {
    id: "streak-30",
    title: "Habit Formed",
    description: "30 day Streak",
    earned: (s) => s.streak >= 30,
  },
  { id: "level-5", title: "Level 5", description: "Reach Level 5", earned: (s) => s.level >= 5 },
  {
    id: "quests-10",
    title: "Quest Hunter",
    description: "Finish 10 Quests",
    earned: (s) => s.questsDone >= 10,
  },
  {
    id: "habit-first",
    title: "First Vote",
    description: "Log a Habit",
    earned: (s) => s.habitsLogged >= 1,
  },
  {
    id: "habit-streak-7",
    title: "Habit Week",
    description: "7 day Habit streak",
    earned: (s) => s.habitStreak >= 7,
  },
  {
    id: RESET_BADGE_ID,
    title: "Reset Complete",
    description: "Finish a Reset program",
    earned: (s) => s.resetCompleted,
  },
  {
    id: GOAL_BADGE_ID,
    title: "Goal Reached",
    description: "Finish a Goal",
    earned: (s) => s.goalFinished,
  },
];

// ---- evaluation --------------------------------------------------------------------------------

export interface QuestStatus {
  id: string;
  title: string;
  period: "daily" | "weekly";
  progress: number;
  target: number;
  unit: string;
  done: boolean;
  xp: number;
  points: number;
}

export interface ProgressResult {
  /** Awards to append to the ledger (none already stored). */
  newAwards: NewAward[];
  /** Badges to record as unlocked. */
  newBadges: string[];
  quests: QuestStatus[];
  streak: number;
  xp: number;
  points: number;
  level: { level: number; intoLevel: number; forNext: number };
  /** Streak freeze tokens still held, and the days they have covered. */
  freezes: number;
  frozenDays: string[];
  /** This week's boss. */
  boss: BossStatus;
}

export function evaluateProgress(input: ProgressInput): ProgressResult {
  const todayDay = dayOf(input.now);
  const paused = pausedDays(input.pausePeriods, input.now);
  const isUnder = daysUnderLimits(input.limits, input.usage);
  const completed = input.sessions.filter((s) => s.outcome === "COMPLETED");
  const facts: Facts = {
    today: todayDay,
    week: weekStart(todayDay),
    completed,
    isUnder,
    paused,
    firstDay: input.firstDay,
  };

  const have = new Set(input.awards.map((a) => `${a.reason}|${a.sourceId}`));
  const newAwards: NewAward[] = [];
  const add = (a: NewAward) => {
    const key = `${a.reason}|${a.sourceId}`;
    if (have.has(key)) return;
    have.add(key);
    newAwards.push(a);
  };

  for (const s of completed) {
    const min = Math.floor(s.actualMillis / MIN);
    add({
      reason: "FOCUS_SESSION",
      sourceId: `focus:${s.startMillis}`,
      xp: Math.min(min, 90),
      points: Math.floor(min / 5),
    });
  }

  const lookback = addDays(todayDay, -AWARD_BACKFILL_DAYS);
  const firstAwardDay = input.firstDay > lookback ? input.firstDay : lookback;
  for (let d = firstAwardDay; d < todayDay; d = addDays(d, 1)) {
    if (!paused.has(d) && isUnder(d)) {
      add({ reason: "DAY_UNDER_LIMITS", sourceId: daySourceId(d), xp: 20, points: 10 });
    }
  }

  const quests = QUESTS.map((q): QuestStatus => {
    const key = `${q.id}:${q.period === "daily" ? facts.today : facts.week}`;
    const progress = q.progress(facts);
    const done = progress >= q.target || have.has(`QUEST|${key}`);
    if (progress >= q.target) add({ reason: "QUEST", sourceId: key, xp: q.xp, points: q.points });
    return {
      id: q.id,
      title: q.title,
      period: q.period,
      progress: Math.min(progress, q.target),
      target: q.target,
      unit: q.unit,
      done,
      xp: q.xp,
      points: q.points,
    };
  });

  // Streak freeze: past missed days covered by a held token are skipped like Pause days.
  const plan =
    input.limits.length === 0
      ? { frozen: new Set<string>(), newDays: [] as string[] }
      : planFreezes({
          today: todayDay,
          firstDay: input.firstDay,
          awards: input.awards,
          isUnder,
          paused,
        });
  for (const d of plan.newDays) {
    add({ reason: "FREEZE_USE", sourceId: daySourceId(d), xp: 0, points: 0 });
  }
  const streak = currentStreak({
    today: todayDay,
    firstDay: input.firstDay,
    isUnder,
    paused: new Set([...paused, ...plan.frozen]),
  });

  const weekSessions = thisWeek(facts);
  const bossResult = evaluateBoss({
    week: facts.week,
    stats: {
      focusMinutes: focusMinutes(weekSessions),
      focusSessions: weekSessions.length,
      resetCompleted: input.awards.filter(
        (a) => a.reason === "RESET_COMPLETE" && dayOf(a.atMillis) >= facts.week,
      ).length,
    },
    awarded: have.has(`BOSS|boss:${facts.week}`),
  });
  if (bossResult.award) add(bossResult.award);

  const allAwards = [...input.awards, ...newAwards.map((a) => ({ ...a, id: "", atMillis: 0 }))];
  const t = totals(allAwards);
  const level = levelForXp(t.xp);
  const stats: BadgeStats = {
    sessions: completed.length,
    longestSessionMin: Math.max(0, ...completed.map((s) => Math.floor(s.actualMillis / MIN))),
    beastCompleted: completed.some((s) => s.mode === "BEAST"),
    streak,
    level: level.level,
    questsDone: [...have].filter((k) => k.startsWith("QUEST|")).length,
    habitStreak: input.habits?.bestStreak ?? 0,
    habitsLogged: input.habits?.logged ?? 0,
    resetCompleted: input.unlockedBadges.includes(RESET_BADGE_ID),
    goalFinished: input.unlockedBadges.includes(GOAL_BADGE_ID),
  };
  const unlocked = new Set(input.unlockedBadges);
  const newBadges = BADGES.filter((b) => !unlocked.has(b.id) && b.earned(stats)).map((b) => b.id);

  return {
    newAwards,
    newBadges,
    quests,
    streak,
    xp: t.xp,
    points: t.points,
    level,
    freezes: freezeTokens(allAwards),
    frozenDays: [...plan.frozen].sort(),
    boss: bossResult.status,
  };
}

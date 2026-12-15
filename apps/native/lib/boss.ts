/**
 * Weekly boss: one themed goal per week (Monday start) with an Award on defeat. Pure logic; the
 * week and the stats come from the caller (so the injected clock lives in evaluateProgress). The
 * boss for a week is derived from the week itself, so it needs no storage to stay stable.
 */
export interface BossDef {
  id: string;
  name: string;
  /** What progress counts. */
  kind: "minutes" | "sessions";
  target: number;
  unit: string;
  xp: number;
  points: number;
}

export const BOSSES: BossDef[] = [
  {
    id: "gloom-golem",
    name: "Gloom Golem",
    kind: "minutes",
    target: 240,
    unit: "min",
    xp: 120,
    points: 60,
  },
  {
    id: "doom-drake",
    name: "Doom Drake",
    kind: "sessions",
    target: 8,
    unit: "sessions",
    xp: 120,
    points: 60,
  },
  {
    id: "fog-wraith",
    name: "Fog Wraith",
    kind: "minutes",
    target: 180,
    unit: "min",
    xp: 100,
    points: 50,
  },
];

export const BOSS_REASON = "BOSS" as const;

/** A Reset program completed this week counts as this much toward the boss (SPEC-v3 section 5). */
export const RESET_BOSS_CREDIT = { minutes: 60, sessions: 2 } as const;

export interface BossStats {
  focusMinutes: number;
  focusSessions: number;
  /** Reset programs completed this week; each adds [RESET_BOSS_CREDIT]. */
  resetCompleted?: number;
}

export interface BossStatus {
  week: string;
  bossId: string;
  name: string;
  progress: number;
  target: number;
  unit: string;
  defeated: boolean;
  xp: number;
  points: number;
}

/** Whole weeks since 1970-01-05 (a Monday), so the boss rotates every week. */
function weekNumber(week: string): number {
  const [y, m, d] = week.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1970, 0, 5)) / (7 * 86_400_000));
}

export function bossForWeek(week: string): BossDef {
  const n = weekNumber(week);
  return BOSSES[((n % BOSSES.length) + BOSSES.length) % BOSSES.length];
}

export function evaluateBoss(a: { week: string; stats: BossStats; awarded: boolean }): {
  status: BossStatus;
  /** The Award to append when the boss was just beaten; null otherwise. */
  award: { reason: typeof BOSS_REASON; sourceId: string; xp: number; points: number } | null;
} {
  const boss = bossForWeek(a.week);
  const resets = a.stats.resetCompleted ?? 0;
  const raw =
    boss.kind === "minutes"
      ? a.stats.focusMinutes + resets * RESET_BOSS_CREDIT.minutes
      : a.stats.focusSessions + resets * RESET_BOSS_CREDIT.sessions;
  const beaten = raw >= boss.target;
  const defeated = beaten || a.awarded;
  return {
    status: {
      week: a.week,
      bossId: boss.id,
      name: boss.name,
      progress: defeated ? boss.target : Math.min(raw, boss.target),
      target: boss.target,
      unit: boss.unit,
      defeated,
      xp: boss.xp,
      points: boss.points,
    },
    award:
      beaten && !a.awarded
        ? { reason: BOSS_REASON, sourceId: `boss:${a.week}`, xp: boss.xp, points: boss.points }
        : null,
  };
}

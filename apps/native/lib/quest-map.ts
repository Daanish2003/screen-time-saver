/**
 * Quest Map derivations: today's trail, weekly goals, companion state and Insights stat tiles.
 * Pure; reads Quest status and Insights, never writes. The weekly boss (#60) plugs in beside
 * `weeklyGoals` on Home.
 */
import type { CompanionState } from "@/theme/companion";

import type { Insights } from "./insights";
import { formatMinutes, minutes } from "./usage";

/** The slice of a Quest status the Quest Map needs. */
export interface GoalQuest {
  id: string;
  title: string;
  period: "daily" | "weekly";
  progress: number;
  target: number;
  unit: string;
  done: boolean;
}

export type TrailState = "done" | "current" | "upcoming" | "missed";

export interface TrailNode {
  id: string;
  title: string;
  /** Short progress text, e.g. "10/30 min". */
  detail: string;
  state: TrailState;
  /** TalkBack label. */
  a11y: string;
}

const STATE_WORD: Record<TrailState, string> = {
  done: "done",
  current: "next",
  upcoming: "not started",
  missed: "over the goal",
};

function node(n: Omit<TrailNode, "a11y">, progressWords: string): TrailNode {
  return { ...n, a11y: `${n.title}, ${progressWords}, ${STATE_WORD[n.state]}` };
}

/**
 * Today's goals as a trail: the screen-time goal first, then today's Quests. The first node that
 * is neither done nor missed is the current one; later open nodes are upcoming.
 */
export function buildTrail(a: {
  quests: GoalQuest[];
  usedMin: number;
  goalMin: number;
}): TrailNode[] {
  const over = a.usedMin > a.goalMin;
  const raw: { n: Omit<TrailNode, "a11y">; words: string }[] = [
    {
      n: {
        id: "screen-time",
        title: "Stay under your daily goal",
        detail: `${formatMinutes(a.usedMin)} of ${formatMinutes(a.goalMin)}`,
        state: over ? "missed" : "done",
      },
      words: `${formatMinutes(a.usedMin)} of ${formatMinutes(a.goalMin)} used`,
    },
    ...a.quests
      .filter((q) => q.period === "daily")
      .map((q) => ({
        n: {
          id: q.id,
          title: q.title,
          detail: `${q.progress}/${q.target} ${q.unit}`,
          state: (q.done ? "done" : "upcoming") as TrailState,
        },
        words: `${q.progress} of ${q.target} ${q.unit}`,
      })),
  ];
  let currentSet = false;
  return raw.map(({ n, words }) => {
    if (n.state === "upcoming" && !currentSet) {
      currentSet = true;
      n = { ...n, state: "current" };
    }
    return node(n, words);
  });
}

export interface WeeklyGoal {
  id: string;
  title: string;
  detail: string;
  fraction: number;
  done: boolean;
}

export function weeklyGoals(quests: GoalQuest[]): {
  items: WeeklyGoal[];
  done: number;
  total: number;
} {
  const items = quests
    .filter((q) => q.period === "weekly")
    .map((q) => ({
      id: q.id,
      title: q.title,
      detail: `${q.progress}/${q.target} ${q.unit}`,
      fraction: q.target > 0 ? Math.min(q.progress / q.target, 1) : 0,
      done: q.done,
    }));
  return { items, done: items.filter((i) => i.done).length, total: items.length };
}

export function companionStateFor(a: {
  usedMin: number;
  goalMin: number;
  dailyDone: number;
  dailyTotal: number;
}): CompanionState {
  if (a.dailyTotal > 0 && a.dailyDone === a.dailyTotal) return "celebrating";
  return a.usedMin > a.goalMin ? "idle" : "happy";
}

export interface StatTile {
  id: string;
  label: string;
  value: string;
  hint: string;
  /** TalkBack label for the whole tile. */
  a11y: string;
}

/** Dense stat tiles for Insights, derived from the 7-day window. */
export function buildStatTiles(i: Insights, labels: Record<string, string>): StatTile[] {
  const tile = (id: string, label: string, value: string, hint: string): StatTile => ({
    id,
    label,
    value,
    hint,
    a11y: `${label}: ${value}${hint ? `, ${hint}` : ""}`,
  });
  const totalMin = minutes(i.totalMs);
  const average = i.days.length > 0 ? Math.round(totalMin / i.days.length) : 0;
  const busiest = i.days.reduce<Insights["days"][number] | null>(
    (best, d) => (d.ms > 0 && (!best || d.ms > best.ms) ? d : best),
    null,
  );
  const top = i.apps[0];
  const opens = i.apps.reduce((s, a) => s + a.opens, 0);
  const continued = i.reasons.reduce((s, r) => s + r.count, 0);
  const blocks = continued + i.wentBack;
  return [
    tile("total", "Total", formatMinutes(totalMin), "last 7 days"),
    tile("average", "Daily average", formatMinutes(average), "per day"),
    tile(
      "busiest",
      "Busiest day",
      busiest ? formatMinutes(minutes(busiest.ms)) : "None",
      busiest ? busiest.day : "",
    ),
    tile(
      "top",
      "Top app",
      top ? (labels[top.pkg] ?? top.pkg) : "None",
      top ? formatMinutes(minutes(top.ms)) : "",
    ),
    tile("opens", "App opens", String(opens), "all apps"),
    tile(
      "went-back",
      "Went back",
      blocks > 0 ? `${Math.round((i.wentBack / blocks) * 100)}%` : "n/a",
      blocks > 0 ? `${i.wentBack} of ${blocks} blocks` : "no blocks",
    ),
    tile(
      "gaps",
      "Unprotected",
      i.gapMs > 0 ? formatMinutes(Math.max(1, minutes(i.gapMs))) : "None",
      i.gaps.length > 0
        ? `${i.gaps.length} gap${i.gaps.length === 1 ? "" : "s"}`
        : "blocking was on",
    ),
  ];
}

/**
 * Companion logic: which mood Mo shows, how grown Mo is, and which rewards just happened.
 * Pure functions; the clock is injected as `now`. Level comes from XP (see `levelForXp`).
 */
import type { CompanionState } from "../theme/companion";
import type { BlockEventRow, SessionRecordRow } from "./wire";

const MIN = 60_000;
/** A finished Focus Session makes Mo celebrate this long, then stay happy for `HAPPY_MS`. */
const CELEBRATE_MS = 5 * MIN;
const HAPPY_MS = 60 * MIN;
/** Going back from a Block keeps Mo happy this long. */
const BLOCK_HAPPY_MS = 30 * MIN;
const STREAK_HAPPY = 3;

export type CompanionStage = "kit" | "fox" | "elder";

/** How grown Mo looks at a Level. */
export function companionStage(level: number): CompanionStage {
  if (level >= 10) return "elder";
  if (level >= 5) return "fox";
  return "kit";
}

export interface CompanionInput {
  now: number;
  streak: number;
  blocks: BlockEventRow[];
  sessions: SessionRecordRow[];
  /** A level-up or badge was just earned (cleared by the caller after a moment). */
  celebrating?: boolean;
  onBlockScreen?: boolean;
}

export function companionStateFor(i: CompanionInput): CompanionState {
  if (i.celebrating) return "celebrating";
  const finished = i.sessions.filter((s) => s.outcome === "COMPLETED");
  const endedAgo = (s: SessionRecordRow) => i.now - (s.startMillis + s.actualMillis);
  if (finished.some((s) => endedAgo(s) <= CELEBRATE_MS)) return "celebrating";
  if (i.onBlockScreen) return "breathing";
  if (finished.some((s) => endedAgo(s) <= HAPPY_MS)) return "happy";
  if (i.blocks.some((b) => b.outcome === "WENT_BACK" && i.now - b.atMillis <= BLOCK_HAPPY_MS)) {
    return "happy";
  }
  return i.streak >= STREAK_HAPPY ? "happy" : "idle";
}

export type RewardEvent = "LEVEL_UP" | "BADGE" | "SESSION_FINISHED";

export interface RewardSnapshot {
  level: number;
  badges: string[];
  finishedSessions: number;
}

/** Rewards earned between two snapshots. The first snapshot (app open) never fires anything. */
export function rewardEvents(prev: RewardSnapshot | null, next: RewardSnapshot): RewardEvent[] {
  if (!prev) return [];
  const out: RewardEvent[] = [];
  if (next.level > prev.level) out.push("LEVEL_UP");
  if (next.badges.some((b) => !prev.badges.includes(b))) out.push("BADGE");
  if (next.finishedSessions > prev.finishedSessions) out.push("SESSION_FINISHED");
  return out;
}

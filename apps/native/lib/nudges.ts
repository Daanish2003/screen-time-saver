import { nudge, type NudgeRow } from "./wire";

export type { NudgeOutcome, NudgeRow, NudgeTrigger } from "./wire";

/** XP (and a little Points) for a Nudge response (accepting or leaving within 2 minutes); the daily cap of 3 is enforced natively. */
export const NUDGE_BONUS_XP = 2;
/** Points for the same response: small, so it never dominates Focus Sessions or Quests. */
export const NUDGE_BONUS_POINTS = 1;

/** Parses an ended-Nudge line (versioned JSON, or the old space-delimited one). */
export const parseNudge = (line: string): NudgeRow | null => nudge.parse(line);

/** The ledger Award for a Nudge response, or null when it earned no bonus. (reason, sourceId) is unique. */
export function nudgeAward(n: NudgeRow) {
  if (!n.bonus) return null;
  return {
    reason: "NUDGE_RESPONSE" as const,
    sourceId: `nudge:${n.atMillis}:${n.pkg}`,
    xp: NUDGE_BONUS_XP,
    points: NUDGE_BONUS_POINTS,
  };
}

export type NudgeTrigger = "CONTINUOUS" | "OPENS";
export type NudgeOutcome = "ACCEPTED" | "DISMISSED" | "LEFT" | "IGNORED";

/** XP (and a little Points) for a Nudge response (accepting or leaving within 2 minutes); the daily cap of 3 is enforced natively. */
export const NUDGE_BONUS_XP = 2;
/** Points for the same response: small, so it never dominates Focus Sessions or Quests. */
export const NUDGE_BONUS_POINTS = 1;

export interface NudgeRow {
  /** When the Nudge was shown. */
  atMillis: number;
  pkg: string;
  trigger: NudgeTrigger;
  outcome: NudgeOutcome;
  /** Whether the response earned the XP bonus. */
  bonus: boolean;
}

const TRIGGERS: readonly string[] = ["CONTINUOUS", "OPENS"];
const OUTCOMES: readonly string[] = ["ACCEPTED", "DISMISSED", "LEFT", "IGNORED"];

/** Parses the native queue line "<shownAtMillis> <package> <TRIGGER> <OUTCOME> <bonus 0|1>". */
export function parseNudge(line: string): NudgeRow | null {
  const p = line.trim().split(" ");
  if (p.length !== 5) return null;
  const atMillis = Number(p[0]);
  if (!Number.isInteger(atMillis) || !TRIGGERS.includes(p[2]) || !OUTCOMES.includes(p[3])) {
    return null;
  }
  if (p[4] !== "0" && p[4] !== "1") return null;
  return {
    atMillis,
    pkg: p[1],
    trigger: p[2] as NudgeTrigger,
    outcome: p[3] as NudgeOutcome,
    bonus: p[4] === "1",
  };
}

/** The ledger Award for a Nudge response, or null when it earned no bonus. (reason, sourceId) is unique. */
export function nudgeAward(n: NudgeRow) {
  if (!n.bonus) return null;
  return {
    reason: "NUDGE_RESPONSE",
    sourceId: `nudge:${n.atMillis}:${n.pkg}`,
    xp: NUDGE_BONUS_XP,
    points: NUDGE_BONUS_POINTS,
  };
}

export interface NudgeSource {
  getNudges(): string[];
  /** Removes the first [count] lines of the native queue. */
  removeNudges(count: number): void;
}

export interface NudgeSink {
  insert(nudge: NudgeRow): Promise<void>;
}

/** Moves ended Nudges from the native queue into SQLite. Returns how many were stored. */
export async function drainNudges(source: NudgeSource, sink: NudgeSink): Promise<number> {
  const lines = source.getNudges();
  let stored = 0;
  for (const line of lines) {
    const nudge = parseNudge(line);
    if (!nudge) continue;
    await sink.insert(nudge);
    stored++;
  }
  // Removed only after every insert succeeded; inserts are idempotent, so a crash here is safe.
  if (lines.length > 0) source.removeNudges(lines.length);
  return stored;
}

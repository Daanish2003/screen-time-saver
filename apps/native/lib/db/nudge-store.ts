import { nudgeAward, type NudgeRow } from "../nudges";

/** The slice of a SQLite connection the Nudge insert needs (adapted from expo-sqlite in ./index). */
export interface NudgeDb {
  run(sql: string, ...params: (string | number | null)[]): Promise<void>;
  /** Runs [fn] in one transaction: all of it commits, or none of it does. */
  transaction(fn: () => Promise<void>): Promise<void>;
}

/** Inserts the Nudge row and its Award together, so a crash cannot leave one without the other. */
export async function insertNudgeWithAward(
  db: NudgeDb,
  n: NudgeRow,
  newId: () => string,
): Promise<void> {
  await db.transaction(async () => {
    await db.run(
      "INSERT OR IGNORE INTO nudge (at_millis, pkg, trigger_kind, outcome, bonus) VALUES (?, ?, ?, ?, ?)",
      n.atMillis,
      n.pkg,
      n.trigger,
      n.outcome,
      n.bonus ? 1 : 0,
    );
    const a = nudgeAward(n);
    if (a) {
      await db.run(
        "INSERT OR IGNORE INTO award (id, at_millis, xp, points, reason, source_id) VALUES (?, ?, ?, ?, ?, ?)",
        newId(),
        n.atMillis,
        a.xp,
        a.points,
        a.reason,
        a.sourceId,
      );
    }
  });
}

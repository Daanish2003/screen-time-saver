import { insertAward } from "../awards";
import { nudgeAward, type NudgeRow } from "../nudges";
import type { SqlWriter } from "./sql-writer";

/**
 * Inserts the Nudge row and its Award. Call it inside the drain transaction so a crash cannot leave one
 * without the other.
 */
export async function insertNudgeWithAward(
  db: SqlWriter,
  n: NudgeRow,
  newId: () => string,
): Promise<void> {
  await db.run(
    "INSERT OR IGNORE INTO nudge (at_millis, pkg, trigger_kind, outcome, bonus) VALUES (?, ?, ?, ?, ?)",
    n.atMillis,
    n.pkg,
    n.trigger,
    n.outcome,
    n.bonus ? 1 : 0,
  );
  const a = nudgeAward(n);
  if (a) await insertAward(db, { id: newId(), atMillis: n.atMillis, ...a });
}

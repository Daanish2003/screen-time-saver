import { buyFreeze, type BuyFreezeResult } from "../freeze";
import { insertAward, rowToAward, type AwardRow } from "../awards";
import { newId } from "../uuid";
import { getDb } from "./index";
import { sqlWriter } from "./sql-writer";

/** Spends Points on a Streak freeze token by appending a negative-Points Award. */
export async function buyStreakFreeze(now = Date.now()): Promise<BuyFreezeResult> {
  const db = await getDb();
  const [bal, awards] = await Promise.all([
    db.getFirstAsync<{ p: number | null }>("SELECT SUM(points) AS p FROM award"),
    db.getAllAsync<AwardRow>(
      "SELECT id, at_millis, xp, points, reason, source_id FROM award WHERE reason LIKE 'FREEZE_%'",
    ),
  ]);
  const result = buyFreeze({
    points: bal?.p ?? 0,
    awards: awards.map(rowToAward),
    now,
    newId,
  });
  if (!result.ok) return result;
  await insertAward(sqlWriter(db), result.award);
  return result;
}

import { buyFreeze, type BuyFreezeResult } from "../freeze";
import type { Award } from "../progress";
import { newId } from "../uuid";
import { getDb } from "./index";

/** Spends Points on a Streak freeze token by appending a negative-Points Award. */
export async function buyStreakFreeze(now = Date.now()): Promise<BuyFreezeResult> {
  const db = await getDb();
  const [bal, awards] = await Promise.all([
    db.getFirstAsync<{ p: number | null }>("SELECT SUM(points) AS p FROM award"),
    db.getAllAsync<{
      id: string;
      at_millis: number;
      xp: number;
      points: number;
      reason: string;
      source_id: string;
    }>(
      "SELECT id, at_millis, xp, points, reason, source_id FROM award WHERE reason LIKE 'FREEZE_%'",
    ),
  ]);
  const result = buyFreeze({
    points: bal?.p ?? 0,
    awards: awards.map((r): Award => ({
      id: r.id,
      atMillis: r.at_millis,
      xp: r.xp,
      points: r.points,
      reason: r.reason,
      sourceId: r.source_id,
    })),
    now,
    newId,
  });
  if (!result.ok) return result;
  const a = result.award;
  await db.runAsync(
    "INSERT INTO award (id, at_millis, xp, points, reason, source_id) VALUES (?, ?, ?, ?, ?, ?)",
    a.id,
    a.atMillis,
    a.xp,
    a.points,
    a.reason,
    a.sourceId,
  );
  return result;
}

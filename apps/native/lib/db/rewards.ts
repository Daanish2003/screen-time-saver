import { redeemReward, validateReward, type RedeemResult, type Reward } from "../rewards";
import { newId } from "../uuid";
import { getDb } from "./index";

interface Row {
  id: string;
  name: string;
  cost: number;
  archived: number;
}

export async function loadRewards(): Promise<Reward[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    "SELECT id, name, cost, archived FROM reward ORDER BY created_at",
  );
  return rows.map((r) => ({ id: r.id, name: r.name, cost: r.cost, archived: r.archived === 1 }));
}

/** Creates (no id) or edits (id) a Reward. Returns an error message when invalid. */
export async function saveReward(
  name: string,
  cost: number,
  id?: string,
  now = Date.now(),
): Promise<string | null> {
  const v = validateReward(name, cost);
  if (!v.ok) return v.error;
  const db = await getDb();
  if (id) {
    await db.runAsync("UPDATE reward SET name = ?, cost = ? WHERE id = ?", v.name, v.cost, id);
  } else {
    await db.runAsync(
      "INSERT INTO reward (id, name, cost, archived, created_at) VALUES (?, ?, ?, 0, ?)",
      newId(),
      v.name,
      v.cost,
      now,
    );
  }
  return null;
}

export async function archiveReward(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE reward SET archived = 1 WHERE id = ?", id);
}

/** Spends Points on a Reward by appending a negative-Points Award; refused when unaffordable. */
export async function redeem(rewardId: string, now = Date.now()): Promise<RedeemResult> {
  const db = await getDb();
  const reward = (await loadRewards()).find((r) => r.id === rewardId);
  if (!reward) return { ok: false, error: "ARCHIVED" };
  const bal = await db.getFirstAsync<{ p: number | null }>("SELECT SUM(points) AS p FROM award");
  const result = redeemReward({ reward, points: bal?.p ?? 0, now, newId });
  if (!result.ok) return result;
  const a = result.award;
  await db.runAsync(
    "INSERT INTO award (id, at_millis, xp, points, reason, source_id, reward_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    a.id,
    a.atMillis,
    a.xp,
    a.points,
    a.reason,
    a.sourceId,
    a.rewardId ?? null,
  );
  return result;
}

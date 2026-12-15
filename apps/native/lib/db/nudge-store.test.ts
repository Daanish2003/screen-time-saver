// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import type { NudgeRow } from "../nudges";
import { MIGRATIONS } from "./migrations";
import { insertNudgeWithAward } from "./nudge-store";
import type { SqlWriter } from "./sql-writer";

function setup() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlWriter = { run: async (sql, ...p) => void raw.prepare(sql).run(...p) };
  /** The drain transaction the Nudge insert runs inside. */
  const inTransaction = async (fn: () => Promise<void>) => {
    raw.exec("BEGIN");
    try {
      await fn();
      raw.exec("COMMIT");
    } catch (e) {
      raw.exec("ROLLBACK");
      throw e;
    }
  };
  return { raw, db, inTransaction };
}

const nudge: NudgeRow = {
  atMillis: 5,
  pkg: "com.x",
  trigger: "OPENS",
  outcome: "ACCEPTED",
  bonus: true,
};

describe("insertNudgeWithAward", () => {
  it("writes the Nudge and its XP and Points Award together, once", async () => {
    const { raw, db } = setup();
    await insertNudgeWithAward(db, nudge, () => "a1");
    await insertNudgeWithAward(db, nudge, () => "a2"); // re-drain is idempotent
    expect(raw.prepare("SELECT COUNT(*) AS n FROM nudge").get()).toEqual({ n: 1 });
    const awards = raw.prepare("SELECT xp, points, reason FROM award").all();
    expect(awards).toEqual([{ xp: 2, points: 1, reason: "NUDGE_RESPONSE" }]);
  });

  it("rolls the Nudge row back with the drain transaction when the Award insert fails", async () => {
    const { raw, db, inTransaction } = setup();
    raw.exec("DROP TABLE award");
    await expect(
      inTransaction(() => insertNudgeWithAward(db, nudge, () => "a1")),
    ).rejects.toThrow();
    expect(raw.prepare("SELECT COUNT(*) AS n FROM nudge").get()).toEqual({ n: 0 });
  });

  it("writes no Award for a Nudge without a bonus", async () => {
    const { raw, db } = setup();
    await insertNudgeWithAward(db, { ...nudge, bonus: false }, () => "a1");
    expect(raw.prepare("SELECT COUNT(*) AS n FROM award").get()).toEqual({ n: 0 });
  });
});

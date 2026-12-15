// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./migrations";
import { UPSERT_BOSS_SQL } from "./boss-sql";

function freshDb() {
  const db = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) db.exec(m);
  return db;
}

describe("boss_progress on real SQLite", () => {
  it("upserts one row per week, keeping the original id and defeat time", () => {
    const db = freshDb();
    const up = (id: string, progress: number, defeated: number | null, now: number) =>
      db
        .prepare(UPSERT_BOSS_SQL)
        .run(id, "2026-03-09", "gloom-golem", progress, 240, defeated, now);
    up("id-1", 10, null, 100);
    up("id-2", 240, 200, 200);
    up("id-3", 240, 300, 300);
    const rows = db.prepare("SELECT * FROM boss_progress").all();
    expect(rows).toEqual([
      {
        id: "id-1",
        week: "2026-03-09",
        boss_id: "gloom-golem",
        progress: 240,
        target: 240,
        defeated_at: 200,
        updated_at: 300,
      },
    ]);
  });

  it("buying and using a freeze flow through the append-only ledger", () => {
    const db = freshDb();
    const ins = db.prepare(
      "INSERT INTO award (id, at_millis, xp, points, reason, source_id) VALUES (?, 1, 0, ?, ?, ?)",
    );
    ins.run("a", 100, "QUEST", "q");
    ins.run("b", -50, "FREEZE_BUY", "b");
    ins.run("c", 0, "FREEZE_USE", "day:2026-03-10");
    expect(() => ins.run("d", 0, "FREEZE_USE", "day:2026-03-10")).toThrow();
    expect(db.prepare("SELECT SUM(points) AS p FROM award").get()).toEqual({ p: 50 });
  });
});

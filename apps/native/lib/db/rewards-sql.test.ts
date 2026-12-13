// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./migrations";

/** Runs every real migration against real SQLite, then exercises the Reward ledger SQL. */
function freshDb() {
  const db = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) db.exec(m);
  return db;
}

const insertAward = (db: DatabaseSync, id: string, xp: number, points: number, rewardId?: string) =>
  db
    .prepare(
      "INSERT INTO award (id, at_millis, xp, points, reason, source_id, reward_id) VALUES (?, 1, ?, ?, ?, ?, ?)",
    )
    .run(id, xp, points, rewardId ? "REWARD" : "QUEST", id, rewardId ?? null);

describe("Reward schema on real SQLite", () => {
  it("stores a negative-Points Award that points at its Reward", () => {
    const db = freshDb();
    db.prepare(
      "INSERT INTO reward (id, name, cost, created_at) VALUES ('r1', 'Movie', 50, 1)",
    ).run();
    insertAward(db, "a1", 100, 80);
    insertAward(db, "a2", 0, -50, "r1");
    const row = db.prepare("SELECT points, xp, reward_id FROM award WHERE id = 'a2'").get();
    expect(row).toEqual({ points: -50, xp: 0, reward_id: "r1" });
    const sum = db.prepare("SELECT SUM(points) AS p, SUM(xp) AS x FROM award").get();
    expect(sum).toEqual({ p: 30, x: 100 });
  });

  it("keeps the ledger append-only after adding reward_id", () => {
    const db = freshDb();
    db.prepare(
      "INSERT INTO reward (id, name, cost, created_at) VALUES ('r1', 'Movie', 50, 1)",
    ).run();
    insertAward(db, "a2", 0, -50, "r1");
    expect(() => db.exec("UPDATE award SET points = 0")).toThrow(/append-only/);
    expect(() => db.exec("DELETE FROM award")).toThrow(/append-only/);
  });

  it("lets Rewards be edited and archived, and refuses a non-positive cost", () => {
    const db = freshDb();
    db.prepare(
      "INSERT INTO reward (id, name, cost, created_at) VALUES ('r1', 'Movie', 50, 1)",
    ).run();
    db.exec("UPDATE reward SET name = 'Film', cost = 60, archived = 1 WHERE id = 'r1'");
    expect(db.prepare("SELECT name, cost, archived FROM reward").get()).toEqual({
      name: "Film",
      cost: 60,
      archived: 1,
    });
    expect(() =>
      db.exec("INSERT INTO reward (id, name, cost, created_at) VALUES ('r2', 'x', 0, 1)"),
    ).toThrow();
  });
});

// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS, migrate, type MigratableDb } from "./migrations";

function fakeDb(version = 0) {
  const ran: string[] = [];
  const db: MigratableDb = {
    getUserVersion: async () => version,
    setUserVersion: async (v) => {
      version = v;
    },
    exec: async (sql) => {
      if (!["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) ran.push(sql);
    },
  };
  return { db, ran, version: () => version };
}

describe("award ledger migration", () => {
  const sql = MIGRATIONS.find((m) => m.includes("CREATE TABLE award"))!;
  it("is append-only and idempotent per source", () => {
    expect(sql).toContain("BEFORE UPDATE ON award");
    expect(sql).toContain("BEFORE DELETE ON award");
    expect(sql).toContain("UNIQUE (reason, source_id)");
  });
});

describe("rewards migration", () => {
  const sql = MIGRATIONS.find((m) => m.includes("ALTER TABLE award ADD COLUMN reward_id"))!;
  it("adds reward_id to the ledger without touching the append-only triggers", () => {
    expect(sql).toContain("ALTER TABLE award ADD COLUMN reward_id");
    expect(sql).not.toMatch(/DROP TRIGGER/);
    expect(sql).not.toMatch(/DROP TABLE award/);
  });
});

describe("migrate", () => {
  it("applies every migration to a fresh database and records the version", async () => {
    const f = fakeDb();
    await migrate(f.db);
    expect(f.ran).toHaveLength(MIGRATIONS.length);
    expect(f.version()).toBe(MIGRATIONS.length);
  });

  it("is a no-op when already up to date", async () => {
    const f = fakeDb(MIGRATIONS.length);
    await migrate(f.db);
    expect(f.ran).toEqual([]);
  });

  it("applies only the migrations after the current version", async () => {
    const f = fakeDb(MIGRATIONS.length);
    await migrate(f.db, [...MIGRATIONS, "CREATE TABLE later (id TEXT)"]);
    expect(f.ran).toEqual(["CREATE TABLE later (id TEXT)"]);
    expect(f.version()).toBe(MIGRATIONS.length + 1);
  });
});

describe("areas migration", () => {
  function upTo(count: number) {
    const raw = new DatabaseSync(":memory:");
    raw.exec("PRAGMA foreign_keys = ON");
    MIGRATIONS.slice(0, count).forEach((m) => raw.exec(m));
    return raw;
  }
  const idx = MIGRATIONS.findIndex((m) => m.includes("CREATE TABLE area"));

  it("is additive and seeds the five default Areas", () => {
    expect(idx).toBeGreaterThan(-1);
    expect(MIGRATIONS[idx]).not.toMatch(/DROP /);
    const rows = upTo(idx + 1)
      .prepare("SELECT id, hidden FROM area ORDER BY position")
      .all() as { id: string; hidden: number }[];
    expect(rows.map((r) => r.id)).toEqual(["body", "mind", "craft", "people", "money"]);
    expect(rows.every((r) => r.hidden === 0)).toBe(true);
  });

  it("moves Habits made before it to Mind without rewriting them", () => {
    const raw = upTo(idx);
    raw.exec("INSERT INTO identity VALUES (1,'I am a runner',5,5)");
    raw.exec(
      "INSERT INTO habit VALUES ('h1','Run',1,'none',NULL,'Shoes','Run','1234567',NULL,NULL,5,5)",
    );
    raw.exec(MIGRATIONS[idx]);
    const h = raw.prepare("SELECT * FROM habit WHERE id='h1'").get() as any;
    expect(h.area_id).toBe("mind");
    expect(h.name).toBe("Run");
    expect(h.updated_at).toBe(5);
  });
});

describe("pause_period schema", () => {
  const sql = MIGRATIONS.find((m) => m.includes("CREATE TABLE pause_period")) ?? "";

  it("uses start_millis and end_millis, with end_millis NULL while Pause is on", () => {
    const body = sql.slice(sql.indexOf("CREATE TABLE pause_period"));
    expect(body).toContain("start_millis INTEGER PRIMARY KEY NOT NULL");
    expect(body).toMatch(/end_millis INTEGER(?! NOT NULL)/);
  });
});

describe("migrate on real SQLite", () => {
  const realDb = (db: DatabaseSync): MigratableDb => ({
    getUserVersion: async () => (db.prepare("PRAGMA user_version").get() as any).user_version,
    setUserVersion: async (v) => {
      db.exec(`PRAGMA user_version = ${v}`);
    },
    exec: async (sql) => {
      db.exec(sql);
    },
  });

  it("rolls back a failing migration: no half-applied schema, version not bumped", async () => {
    const raw = new DatabaseSync(":memory:");
    const db = realDb(raw);
    const bad = [
      "CREATE TABLE a (x INTEGER)",
      "CREATE TABLE b (x INTEGER); CREATE TABLE a (x INTEGER)",
    ];
    await expect(migrate(db, bad)).rejects.toThrow();
    expect(await db.getUserVersion()).toBe(1);
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    expect(tables.map((t: any) => t.name)).toEqual(["a"]);
    // a fixed migration list re-runs the failed step cleanly
    await migrate(db, [bad[0], "CREATE TABLE b (x INTEGER)"]);
    expect(await db.getUserVersion()).toBe(2);
  });
});

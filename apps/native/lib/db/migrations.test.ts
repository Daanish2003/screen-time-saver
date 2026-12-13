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
      ran.push(sql);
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

describe("pause_period schema", () => {
  const sql = MIGRATIONS.find((m) => m.includes("CREATE TABLE pause_period")) ?? "";

  it("uses start_millis and end_millis, with end_millis NULL while Pause is on", () => {
    const body = sql.slice(sql.indexOf("CREATE TABLE pause_period"));
    expect(body).toContain("start_millis INTEGER PRIMARY KEY NOT NULL");
    expect(body).toMatch(/end_millis INTEGER(?! NOT NULL)/);
  });
});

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

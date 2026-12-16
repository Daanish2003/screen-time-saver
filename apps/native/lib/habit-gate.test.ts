import type { SqlDb } from "./db/sql-writer";
// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import { archiveHabit, createHabit, logHabit, setIdentity } from "./habit-store";
import { habitGateLines, loadHabitGates, setHabitGate } from "./habit-gate";
import { habitGate } from "./wire";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  return { raw, db };
}

const at = (day: string, h = 9) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const input = {
  name: "Run",
  starter: "Put on shoes",
  full: "Run 30 min",
  activeDays: "1234567",
  cue: { kind: "none" } as const,
};

async function setup() {
  const { raw, db } = fresh();
  const now = at("2026-12-14");
  await setIdentity(db, "I am a runner", now);
  const r = await createHabit(db, input, now, () => "h1");
  if (!r.ok) throw new Error(r.error);
  raw.exec("INSERT INTO block VALUES ('com.a','A',NULL,1), ('com.b','B',NULL,1)");
  return { raw, db, now };
}

describe("Habit gate store", () => {
  it("sets, replaces and clears the gate on a Block", async () => {
    const { db } = await setup();
    await setHabitGate(db, "com.a", "h1");
    await setHabitGate(db, "com.a", "h1");
    expect(await loadHabitGates(db)).toEqual([{ pkg: "com.a", habitId: "h1" }]);
    await setHabitGate(db, "com.a", null);
    expect(await loadHabitGates(db)).toEqual([]);
  });

  it("rejects a gate on a Habit that does not exist or is archived", async () => {
    const { db, now } = await setup();
    await expect(setHabitGate(db, "com.a", "nope")).rejects.toThrow();
    await archiveHabit(db, "h1", now);
    await expect(setHabitGate(db, "com.a", "h1")).rejects.toThrow();
  });
});

describe("habitGateLines", () => {
  it("locks the Blocks until the Habit is logged today, then clears until next midnight", async () => {
    const { db, now } = await setup();
    await setHabitGate(db, "com.a", "h1");
    await setHabitGate(db, "com.b", "h1");
    const locked = await habitGateLines(db, now);
    expect(locked.map((l) => habitGate.parse(l))).toEqual([
      { habitId: "h1", clearedUntilMillis: null, pkgs: ["com.a", "com.b"] },
    ]);

    await logHabit(db, "h1", "starter", now);
    const cleared = await habitGateLines(db, now);
    expect(habitGate.parse(cleared[0])?.clearedUntilMillis).toBe(at("2026-12-15", 0));
  });

  it("is locked again the next day", async () => {
    const { db, now } = await setup();
    await setHabitGate(db, "com.a", "h1");
    await logHabit(db, "h1", "full", now);
    const next = await habitGateLines(db, at("2026-12-15", 8));
    expect(habitGate.parse(next[0])?.clearedUntilMillis).toBeNull();
  });

  it("drops gates of archived Habits, Blocks that were removed and days the Habit is not scheduled", async () => {
    const { raw, db, now } = await setup();
    await setHabitGate(db, "com.a", "h1");
    raw.exec("DELETE FROM block WHERE pkg = 'com.a'");
    expect(await habitGateLines(db, now)).toEqual([]);
    raw.exec("INSERT INTO block VALUES ('com.a','A',NULL,1)");
    // 2026-12-14 is a Monday; the Habit is scheduled Tuesday only.
    raw.exec("UPDATE habit SET active_days = '2'");
    expect(await habitGateLines(db, now)).toEqual([]);
    raw.exec("UPDATE habit SET active_days = '1234567'");
    await archiveHabit(db, "h1", now);
    expect(await habitGateLines(db, now)).toEqual([]);
  });

  it("gates a Site by its domain, and drops the gate when the Site is removed", async () => {
    const { raw, db, now } = await setup();
    raw.exec("INSERT INTO site (domain, updated_at) VALUES ('reddit.com', 1)");
    await setHabitGate(db, "reddit.com", "h1");
    await setHabitGate(db, "com.a", "h1");
    const lines = await habitGateLines(db, now);
    expect(lines.map((l) => habitGate.parse(l))).toEqual([
      { habitId: "h1", clearedUntilMillis: null, pkgs: ["com.a", "reddit.com"] },
    ]);
    raw.exec("DELETE FROM site WHERE domain = 'reddit.com'");
    expect(habitGate.parse((await habitGateLines(db, now))[0])?.pkgs).toEqual(["com.a"]);
  });
});

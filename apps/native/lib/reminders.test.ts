import type { SqlDb } from "./db/sql-writer";
// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import { createHabit, setIdentity } from "./habit-store";
import type { Habit } from "./habits";
import { loadReminderIds, planReminders, setReminder } from "./reminders";

const habit = (over: Partial<Habit>): Habit => ({
  id: "h1",
  name: "Run",
  identityId: 1,
  areaId: "mind",
  cue: { kind: "time", time: "07:30" },
  starter: "Put on shoes",
  full: "Run",
  activeDays: "135",
  reward: null,
  archivedAt: null,
  createdAt: 1,
  ...over,
});

describe("planReminders", () => {
  it("plans one weekly notification per scheduled day at the Cue time, only when enabled", () => {
    const plan = planReminders([habit({}), habit({ id: "h2" })], new Set(["h1"]));
    const base = {
      habitId: "h1",
      title: "Run",
      body: "Starter: Put on shoes",
      hour: 7,
      minute: 30,
    };
    expect(plan).toEqual([
      { ...base, weekday: 2 },
      { ...base, weekday: 4 },
      { ...base, weekday: 6 },
    ]);
  });
  it("maps Sunday to 1 (expo weekday)", () => {
    expect(planReminders([habit({ activeDays: "7" })], new Set(["h1"]))[0].weekday).toBe(1);
  });
  it("skips archived Habits and Habits without a time Cue", () => {
    const ids = new Set(["h1", "h2"]);
    expect(
      planReminders([habit({ archivedAt: 5 }), habit({ id: "h2", cue: { kind: "none" } })], ids),
    ).toEqual([]);
  });
});

describe("reminder opt-in store", () => {
  it("is off by default and toggles per Habit", async () => {
    const raw = new DatabaseSync(":memory:");
    raw.exec("PRAGMA foreign_keys = ON");
    for (const m of MIGRATIONS) raw.exec(m);
    const db: SqlDb = {
      run: async (sql, ...p) => void raw.prepare(sql).run(...p),
      all: async (sql, ...p) => raw.prepare(sql).all(...p),
    };
    await setIdentity(db, "I", 1);
    const r = await createHabit(
      db,
      {
        name: "Run",
        starter: "s",
        full: "f",
        activeDays: "1",
        cue: { kind: "time", time: "07:00" },
      },
      1,
    );
    if (!r.ok) throw new Error(r.error);
    expect((await loadReminderIds(db)).size).toBe(0);
    await setReminder(db, r.id, true, 2);
    expect([...(await loadReminderIds(db))]).toEqual([r.id]);
    await setReminder(db, r.id, false, 3);
    expect((await loadReminderIds(db)).size).toBe(0);
  });
});

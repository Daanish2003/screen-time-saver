// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { addCustomArea, loadAreas, moveHabit, setAreaHidden } from "./area-store";
import { MIGRATIONS } from "./db/migrations";
import { createHabit, loadHabits, setIdentity } from "./habit-store";
import type { SqlDb } from "./db/sql-writer";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  return db;
}
const habitInput = {
  name: "Run",
  starter: "Shoes",
  full: "Run 30",
  activeDays: "1234567",
  cue: { kind: "none" } as const,
};
let n = 0;
const newId = () => `h${++n}`;

describe("Areas", () => {
  it("starts with the five defaults, all visible", async () => {
    const areas = await loadAreas(fresh());
    expect(areas.map((a) => a.name)).toEqual(["Body", "Mind", "Craft", "People", "Money"]);
    expect(areas.every((a) => !a.hidden)).toBe(true);
  });

  it("hides and shows an Area", async () => {
    const db = fresh();
    await setAreaHidden(db, "money", true, 10);
    expect((await loadAreas(db)).find((a) => a.id === "money")!.hidden).toBe(true);
    await setAreaHidden(db, "money", false, 11);
    expect((await loadAreas(db)).find((a) => a.id === "money")!.hidden).toBe(false);
  });

  it("adds at most two custom Areas, after the defaults", async () => {
    const db = fresh();
    expect((await addCustomArea(db, "Novels", 10, newId)).ok).toBe(true);
    expect((await addCustomArea(db, "Languages", 11, newId)).ok).toBe(true);
    const third = await addCustomArea(db, "Third", 12, newId);
    expect(third.ok).toBe(false);
    const areas = await loadAreas(db);
    expect(areas.map((a) => a.name).slice(5)).toEqual(["Novels", "Languages"]);
  });

  it("refuses a duplicate or blank name", async () => {
    const db = fresh();
    expect((await addCustomArea(db, "body", 10, newId)).ok).toBe(false);
    expect((await addCustomArea(db, " ", 10, newId)).ok).toBe(false);
  });
});

describe("Habit Area", () => {
  async function withHabit(area?: string) {
    const db = fresh();
    await setIdentity(db, "I am a runner", 1);
    const r = await createHabit(db, { ...habitInput, areaId: area }, 5, newId);
    if (!r.ok) throw new Error(r.error);
    return { db, id: r.id };
  }

  it("defaults a new Habit to Mind", async () => {
    const { db } = await withHabit();
    expect((await loadHabits(db))[0].areaId).toBe("mind");
  });

  it("can be created in an Area and moved to another", async () => {
    const { db, id } = await withHabit("body");
    expect((await loadHabits(db))[0].areaId).toBe("body");
    expect((await moveHabit(db, id, "craft", 9)).ok).toBe(true);
    expect((await loadHabits(db))[0].areaId).toBe("craft");
  });

  it("refuses to move a Habit to an unknown Area", async () => {
    const { db, id } = await withHabit("body");
    expect((await moveHabit(db, id, "ghost", 9)).ok).toBe(false);
    expect((await loadHabits(db))[0].areaId).toBe("body");
  });
});

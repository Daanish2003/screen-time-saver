// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { exportData, importData, type ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import {
  addMilestone,
  completeMilestone,
  createGoal,
  finishGoal,
  linkHabit,
  loadGoals,
  setGoalStatus,
  unlinkHabit,
} from "./goal-store";
import { createHabit, setIdentity } from "./habit-store";

const at = (day: string) => new Date(`${day}T20:00:00`).getTime();

let db: ExportDb;
let n = 0;
const id = () => `id${++n}`;
function open() {
  const r = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) r.exec(m);
  return {
    run: async (sql: string, ...p: unknown[]) => void r.prepare(sql).run(...p),
    all: async (sql: string, ...p: unknown[]) => r.prepare(sql).all(...p),
    exec: async (sql: string) => void r.exec(sql),
  } as ExportDb;
}
beforeEach(async () => {
  n = 0;
  db = open();
  await setIdentity(db, "I am steady", 1);
  await createHabit(
    db,
    {
      name: "Walk",
      starter: "Shoes on",
      full: "20 min",
      activeDays: "1234567",
      cue: { kind: "none" },
    },
    1,
    () => "h1",
  );
});

const input = (title: string, areaId = "body") => ({ title, areaId, targetDate: null });
const goal = async (title = "Run 5k", now = at("2026-12-01")) => {
  const r = await createGoal(db, input(title), now, id);
  if (!r.ok) throw new Error(r.error);
  return r.id;
};
const xp = async () =>
  ((await db.all("SELECT COALESCE(SUM(xp),0) AS x FROM award")) as any[])[0].x as number;

describe("Goals", () => {
  it("allows at most three active Goals; paused and dropped ones free a slot", async () => {
    const a = await goal("A");
    await goal("B");
    await goal("C");
    expect((await createGoal(db, input("D"), 1, id)).ok).toBe(false);
    await setGoalStatus(db, a, "paused", 5);
    expect((await createGoal(db, input("D", "mind"), 6, id)).ok).toBe(true);
    // resuming now would exceed the cap
    expect((await setGoalStatus(db, a, "active", 7)).ok).toBe(false);
  });

  it("requires a title and a known Area", async () => {
    expect((await createGoal(db, input(" "), 1, id)).ok).toBe(false);
    expect((await createGoal(db, input("x", "nope"), 1, id)).ok).toBe(false);
  });

  it("holds at most five milestones", async () => {
    const g = await goal();
    for (let i = 0; i < 5; i++) expect((await addMilestone(db, g, `m${i}`, 2, id)).ok).toBe(true);
    expect((await addMilestone(db, g, "m6", 2, id)).ok).toBe(false);
  });

  it("earns 20 XP per milestone once, at most one a day", async () => {
    const g = await goal();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await addMilestone(db, g, `m${i}`, 2, id);
      if (r.ok) ids.push(r.id);
    }
    await completeMilestone(db, ids[0], at("2026-12-02"));
    expect(await xp()).toBe(20);
    await completeMilestone(db, ids[1], at("2026-12-02"));
    expect(await xp()).toBe(20); // a second one the same day earns nothing
    await completeMilestone(db, ids[2], at("2026-12-03"));
    expect(await xp()).toBe(40);
    await completeMilestone(db, ids[0], at("2026-12-09")); // already done: nothing
    expect(await xp()).toBe(40);
  });

  it("finishing earns 100 XP and a Badge after a week", async () => {
    const g = await goal("Run", at("2026-12-01"));
    await finishGoal(db, g, at("2026-12-10"));
    expect(await xp()).toBe(100);
    expect(
      (await db.all("SELECT * FROM badge_unlocked WHERE badge_id = 'goal-finished'")).length,
    ).toBe(1);
    expect((await loadGoals(db))[0].status).toBe("finished");
  });

  it("finishing within seven days of creation earns no bonus", async () => {
    const g = await goal("Quick", at("2026-12-01"));
    await finishGoal(db, g, at("2026-12-05"));
    expect(await xp()).toBe(0);
    expect((await db.all("SELECT * FROM badge_unlocked")).length).toBe(0);
    expect((await loadGoals(db))[0].status).toBe("finished");
  });

  it("finishing raises Mo's goal line once a day", async () => {
    const a = await goal("A");
    const b = await goal("B");
    const r1 = await finishGoal(db, a, at("2026-12-20"));
    expect(r1).toMatchObject({
      ok: true,
      moLine: "A Goal for your body is done. Enjoy it.",
    });
    const r2 = await finishGoal(db, b, at("2026-12-20"));
    expect(r2).toMatchObject({ ok: true, moLine: null });
  });

  it("frees the cap on finish", async () => {
    const a = await goal("A");
    await goal("B");
    await goal("C");
    await finishGoal(db, a, at("2026-12-20"));
    expect((await createGoal(db, input("D"), 1, id)).ok).toBe(true);
  });

  it("links Habits and keeps them when the Goal is paused or dropped", async () => {
    const g = await goal();
    await linkHabit(db, g, "h1");
    await linkHabit(db, g, "h1"); // idempotent
    await setGoalStatus(db, g, "paused", 5);
    await setGoalStatus(db, g, "dropped", 6);
    expect((await loadGoals(db))[0].habitIds).toEqual(["h1"]);
    expect(await xp()).toBe(0);
    expect(
      (await db.all("SELECT id FROM habit WHERE id = 'h1' AND archived_at IS NULL")).length,
    ).toBe(1);
    await unlinkHabit(db, g, "h1");
    expect((await loadGoals(db))[0].habitIds).toEqual([]);
  });

  it("reports progress as milestones done, never a percent", async () => {
    const g = await goal();
    const m = await addMilestone(db, g, "10 min run", 2, id);
    await addMilestone(db, g, "20 min run", 2, id);
    if (m.ok) await completeMilestone(db, m.id, at("2026-12-02"));
    const p = (await loadGoals(db))[0].progress;
    expect(p).toEqual({ milestonesDone: 1, milestonesTotal: 2, label: "1 of 2 milestones done" });
    expect(JSON.stringify(p)).not.toContain("%");
  });

  it("round-trips through export and import", async () => {
    const g = await goal("Run");
    const m = await addMilestone(db, g, "First", 2, id);
    await linkHabit(db, g, "h1");
    if (m.ok) await completeMilestone(db, m.id, at("2026-12-02"));
    const file = await exportData(db);
    const other = open();
    await importData(other, file);
    const b = await loadGoals(other);
    expect(b).toEqual(await loadGoals(db));
    expect(b[0].habitIds).toEqual(["h1"]);
    expect(b[0].milestones[0].doneAt).not.toBeNull();
  });
});

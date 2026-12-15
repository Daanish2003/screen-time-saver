// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

import { setAreaHidden } from "./area-store";
import { exportData, importData, type ExportDb } from "./db/data-export";
import { MIGRATIONS } from "./db/migrations";
import { addMilestone, completeMilestone, createGoal, loadGoals } from "./goal-store";
import { createHabit, setIdentity } from "./habit-store";
import {
  getYearlyFocusWord,
  loadWheel,
  previousMonth,
  saveMonthlyReview,
  saveRatings,
  setYearlyFocusWord,
  suggestFor,
  summarizeMonth,
} from "./life-wheel-store";

const at = (day: string) => new Date(`${day}T20:00:00`).getTime();

function open() {
  const r = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) r.exec(m);
  return {
    raw: r,
    db: {
      run: async (sql: string, ...p: unknown[]) => void r.prepare(sql).run(...p),
      all: async (sql: string, ...p: unknown[]) => r.prepare(sql).all(...p),
      exec: async (sql: string) => void r.exec(sql),
    } as ExportDb,
  };
}

let db: ExportDb;
beforeEach(async () => {
  db = open().db;
  await setIdentity(db, "I am steady", 1);
});

describe("Life wheel ratings", () => {
  it("saves one rating per Area per month and shows last month beside this month", async () => {
    await saveRatings(db, "2026-11", { body: 6, mind: 5 }, 1);
    const r = await saveRatings(db, "2026-12", { body: 4, mind: 7 }, 2);
    expect(r.ok).toBe(true);
    await saveRatings(db, "2026-12", { body: 5 }, 3); // re-rating overwrites
    const wheel = await loadWheel(db, "2026-12");
    expect(wheel.find((w) => w.areaId === "body")).toMatchObject({
      current: 5,
      previous: 6,
    });
    expect(wheel.find((w) => w.areaId === "mind")).toMatchObject({
      current: 7,
      previous: 5,
    });
    expect(wheel.find((w) => w.areaId === "craft")).toMatchObject({
      current: null,
      previous: null,
    });
  });

  it("rejects ratings outside 1 to 10 and unknown or hidden Areas", async () => {
    expect((await saveRatings(db, "2026-12", { body: 0 }, 1)).ok).toBe(false);
    expect((await saveRatings(db, "2026-12", { body: 11 }, 1)).ok).toBe(false);
    expect((await saveRatings(db, "2026-12", { body: 5.5 }, 1)).ok).toBe(false);
    expect((await saveRatings(db, "2026-12", { nope: 5 }, 1)).ok).toBe(false);
    await setAreaHidden(db, "money", true, 1);
    expect((await saveRatings(db, "2026-12", { money: 5 }, 1)).ok).toBe(false);
    expect((await loadWheel(db, "2026-12")).some((w) => w.areaId === "money")).toBe(false);
  });

  it("knows the previous month across a year boundary", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2026-12")).toBe("2026-11");
  });
});

describe("suggestion", () => {
  it("suggests for the lowest Area, preferring the bigger drop on a tie, and creates nothing", async () => {
    await saveRatings(db, "2026-11", { body: 8, mind: 6, craft: 7 }, 1);
    await saveRatings(db, "2026-12", { body: 4, mind: 4, craft: 7 }, 2);
    const s = suggestFor(await loadWheel(db, "2026-12"))!;
    expect(s.areaId).toBe("body");
    expect(["habit", "goal"]).toContain(s.kind);
    const count = async (t: string) =>
      ((await db.all(`SELECT COUNT(*) AS n FROM ${t}`)) as { n: number }[])[0].n;
    expect(await count("goal")).toBe(0);
    expect(await count("habit")).toBe(0);
  });
  it("has no suggestion until something is rated", async () => {
    expect(suggestFor(await loadWheel(db, "2026-12"))).toBeNull();
  });
});

describe("yearly focus word", () => {
  it("is set per year and replaced when edited", async () => {
    expect(await getYearlyFocusWord(db, "2026")).toBeNull();
    expect((await setYearlyFocusWord(db, "2026", " Steady ", 1)).ok).toBe(true);
    await setYearlyFocusWord(db, "2026", "Brave", 2);
    expect(await getYearlyFocusWord(db, "2026")).toBe("Brave");
    expect((await setYearlyFocusWord(db, "2026", "two words", 3)).ok).toBe(false);
  });
});

describe("Monthly review", () => {
  it("combines wheel, Goals done, Identity score, focus and the focus word; XP once", async () => {
    await createHabit(
      db,
      {
        name: "Walk",
        starter: "s",
        full: "f",
        activeDays: "1234567",
        cue: { kind: "none" },
      },
      1,
      () => "h1",
    );
    const g = await createGoal(
      db,
      { title: "Run", areaId: "body", targetDate: null },
      at("2026-12-01"),
      () => "g1",
    );
    if (!g.ok) throw new Error(g.error);
    await addMilestone(db, "g1", "First", at("2026-12-01"), () => "m1");
    await completeMilestone(db, "m1", at("2026-12-10"));
    await saveRatings(db, "2026-12", { body: 5 }, 1);
    await setYearlyFocusWord(db, "2026", "Steady", 1);

    const now = at("2026-12-28");
    expect((await saveMonthlyReview(db, "2026-12", "Walk more", now)).ok).toBe(true);
    await saveMonthlyReview(db, "2026-12", "Walk even more", now + 1000);

    const s = await summarizeMonth(db, "2026-12", now);
    expect(s.focus).toBe("Walk even more");
    expect(s.focusWord).toBe("Steady");
    expect(s.milestonesDone).toEqual([{ goalTitle: "Run", title: "First" }]);
    expect(s.identityScore).toBe(1); // the milestone vote
    expect(s.wheel.find((w) => w.areaId === "body")!.current).toBe(5);
    const rows = (await db.all("SELECT SUM(xp) AS x FROM award WHERE reason = 'REVIEW_DONE'")) as {
      x: number;
    }[];
    expect(rows[0].x).toBe(15);
    expect((await loadGoals(db))[0].status).toBe("active");
  });
});

describe("export and import", () => {
  it("round-trips ratings, reviews and the focus word", async () => {
    const a = open();
    await setIdentity(a.db, "I am steady", 1);
    await saveRatings(a.db, "2026-12", { body: 5, mind: 7 }, 2);
    await saveMonthlyReview(a.db, "2026-12", "Focus", at("2026-12-28"));
    await setYearlyFocusWord(a.db, "2026", "Steady", 3);
    const text = await exportData(a.db, 99);
    const b = open();
    await importData(b.db, text);
    expect((await loadWheel(b.db, "2026-12")).find((w) => w.areaId === "mind")!.current).toBe(7);
    expect((await summarizeMonth(b.db, "2026-12", at("2026-12-28"))).focus).toBe("Focus");
    expect(await getYearlyFocusWord(b.db, "2026")).toBe("Steady");
  });
});

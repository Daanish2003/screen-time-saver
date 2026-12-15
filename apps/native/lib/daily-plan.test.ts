// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MAX_PLAN, planHabitIds, prioritise, togglePick, type PlanPick } from "./daily-plan";
import { isDailyPlanEnabled, loadPlan, savePlan, setDailyPlanEnabled } from "./daily-plan-store";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  return db;
}

const h = (id: string) => ({ id });

describe("picking the plan", () => {
  it("keeps at most three picks and toggles one off", () => {
    let plan: PlanPick[] = [];
    for (const id of ["a", "b", "c", "d"]) plan = togglePick(plan, { kind: "habit", id });
    expect(plan.map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(MAX_PLAN).toBe(3);
    plan = togglePick(plan, { kind: "habit", id: "b" });
    expect(plan.map((p) => p.id)).toEqual(["a", "c"]);
  });
});

describe("Next up order", () => {
  const due = [h("a"), h("b"), h("c"), h("d")];

  it("puts planned Habits first in pick order and keeps the rest in place", () => {
    const plan: PlanPick[] = [
      { kind: "habit", id: "c" },
      { kind: "habit", id: "a" },
    ];
    expect(prioritise(due, plan, []).map((x) => x.id)).toEqual(["c", "a", "b", "d"]);
  });

  it("leaves the order alone with no plan", () => {
    expect(prioritise(due, [], []).map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("a picked milestone prioritises its Goal's linked Habits", () => {
    const goals = [{ milestoneIds: ["m1"], habitIds: ["d"] }];
    const plan: PlanPick[] = [{ kind: "milestone", id: "m1" }];
    expect(planHabitIds(plan, goals)).toEqual(["d"]);
    expect(prioritise(due, plan, goals).map((x) => x.id)).toEqual(["d", "a", "b", "c"]);
  });
});

describe("plan storage", () => {
  it("is off by default and switches on", async () => {
    const db = fresh();
    expect(await isDailyPlanEnabled(db)).toBe(false);
    await setDailyPlanEnabled(db, true);
    expect(await isDailyPlanEnabled(db)).toBe(true);
  });

  it("holds today's picks and forgets yesterday's", async () => {
    const db = fresh();
    await savePlan(db, "2026-12-10", [{ kind: "habit", id: "a" }]);
    expect(await loadPlan(db, "2026-12-10")).toEqual([{ kind: "habit", id: "a" }]);
    expect(await loadPlan(db, "2026-12-11")).toEqual([]);
  });
});

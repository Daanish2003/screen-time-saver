import { describe, expect, it } from "vitest";

import type { Insights } from "./insights";
import {
  buildStatTiles,
  buildTrail,
  companionStateFor,
  weeklyGoals,
  type GoalQuest,
} from "./quest-map";

const q = (id: string, progress: number, target: number, period: "daily" | "weekly" = "daily") =>
  ({
    id,
    title: id,
    period,
    progress,
    target,
    unit: "min",
    done: progress >= target,
  }) satisfies GoalQuest;

describe("buildTrail", () => {
  it("starts with the screen-time goal and marks the first open node current", () => {
    const t = buildTrail({
      quests: [q("a", 1, 1), q("b", 0, 30), q("c", 0, 1)],
      usedMin: 60,
      goalMin: 180,
    });
    expect(t.map((n) => n.state)).toEqual(["done", "done", "current", "upcoming"]);
    expect(t[0].id).toBe("screen-time");
  });
  it("marks the screen-time node missed when over the goal, and still finds a current node", () => {
    const t = buildTrail({ quests: [q("b", 0, 30)], usedMin: 200, goalMin: 180 });
    expect(t[0].state).toBe("missed");
    expect(t[1].state).toBe("current");
  });
  it("ignores weekly quests", () => {
    const t = buildTrail({ quests: [q("w", 0, 5, "weekly")], usedMin: 0, goalMin: 180 });
    expect(t).toHaveLength(1);
  });
  it("has an accessible label with progress", () => {
    const t = buildTrail({ quests: [q("b", 10, 30)], usedMin: 0, goalMin: 180 });
    expect(t[1].a11y).toContain("10 of 30");
  });
});

describe("weeklyGoals", () => {
  it("lists weekly quests with a fraction and counts done", () => {
    const w = weeklyGoals([q("a", 5, 5, "weekly"), q("b", 1, 4, "weekly"), q("d", 0, 1)]);
    expect(w.items.map((i) => i.fraction)).toEqual([1, 0.25]);
    expect(w.done).toBe(1);
    expect(w.total).toBe(2);
  });
  it("is empty without weekly quests", () => {
    expect(weeklyGoals([]).total).toBe(0);
  });
});

describe("companionStateFor", () => {
  it("celebrates when every daily goal is done", () => {
    expect(companionStateFor({ usedMin: 10, goalMin: 180, dailyDone: 2, dailyTotal: 2 })).toBe(
      "celebrating",
    );
  });
  it("is happy under the goal and idle over it", () => {
    expect(companionStateFor({ usedMin: 10, goalMin: 180, dailyDone: 0, dailyTotal: 2 })).toBe(
      "happy",
    );
    expect(companionStateFor({ usedMin: 200, goalMin: 180, dailyDone: 0, dailyTotal: 2 })).toBe(
      "idle",
    );
  });
  it("does not celebrate with no daily goals", () => {
    expect(companionStateFor({ usedMin: 10, goalMin: 180, dailyDone: 0, dailyTotal: 0 })).toBe(
      "happy",
    );
  });
});

const MIN = 60_000;
const insights = (over: Partial<Insights> = {}): Insights => ({
  from: "2026-01-01",
  to: "2026-01-03",
  days: [
    { day: "2026-01-01", ms: 60 * MIN },
    { day: "2026-01-02", ms: 120 * MIN },
    { day: "2026-01-03", ms: 0 },
  ],
  totalMs: 180 * MIN,
  apps: [
    { pkg: "a", ms: 150 * MIN, opens: 10 },
    { pkg: "b", ms: 30 * MIN, opens: 2 },
  ],
  reasons: [{ reason: "Work", count: 3 }],
  wentBack: 1,
  sites: [],
  gaps: [],
  gapMs: 0,
  exemptMs: 0,
  ...over,
});
const byId = (tiles: ReturnType<typeof buildStatTiles>) =>
  Object.fromEntries(tiles.map((t) => [t.id, t]));

describe("buildStatTiles", () => {
  it("derives the dense tiles", () => {
    const tiles = byId(buildStatTiles(insights(), { a: "Alpha" }));
    expect(tiles.total.value).toBe("3h 00m");
    expect(tiles.average.value).toBe("1h 00m");
    expect(tiles.busiest.hint).toBe("2026-01-02");
    expect(tiles.top.value).toBe("Alpha");
    expect(tiles.opens.value).toBe("12");
    expect(tiles["went-back"].value).toBe("25%");
    expect(tiles.gaps.value).toBe("None");
  });
  it("handles an empty week", () => {
    const tiles = byId(
      buildStatTiles(insights({ days: [], totalMs: 0, apps: [], reasons: [], wentBack: 0 }), {}),
    );
    expect(tiles.average.value).toBe("0m");
    expect(tiles.top.value).toBe("None");
    expect(tiles["went-back"].value).toBe("n/a");
    expect(tiles.busiest.value).toBe("None");
  });
  it("gives every tile a TalkBack label longer than its title", () => {
    for (const t of buildStatTiles(insights(), {}))
      expect(t.a11y.length).toBeGreaterThan(t.label.length);
  });
  it("reports unprotected time", () => {
    const tiles = byId(buildStatTiles(insights({ gapMs: 45 * MIN }), {}));
    expect(tiles.gaps.value).toBe("45m");
  });
});

import { describe, expect, it } from "vitest";

import { AREA_IDS, forArea } from "./areas";
import { AREA_REGISTRY, AREA_TEMPLATES, cardsForGroup } from "./template-registry";
import { dueHabits, pickHero } from "./today-hero";
import type { TodayHabit } from "./use-habits-data";

describe("template registry", () => {
  it("has an entry with onboarding templates for every default Area", () => {
    for (const id of AREA_IDS) expect(AREA_REGISTRY[id].onboarding.length).toBeGreaterThan(0);
    expect(forArea(AREA_TEMPLATES, "body")).toBe(AREA_REGISTRY.body.onboarding);
    expect(forArea(AREA_TEMPLATES, "my-own-area")).toBeUndefined();
  });

  it("merges Craft, People and Money into one picker card and keeps the special notes", () => {
    const cpm = cardsForGroup("cpm");
    expect(cpm.flatMap((c) => c.items.map((i) => i.id))).toEqual([
      "deep-work",
      "skill-practice",
      "reach-out",
      "no-spend",
      "spending",
    ]);
    expect(cpm.some((c) => c.extras?.includes("reach-out"))).toBe(true);
    expect(cpm.some((c) => c.note?.includes("tracking only"))).toBe(true);
    expect(cardsForGroup("body")[0].extras).toEqual(["weight-unit"]);
    expect(cardsForGroup("body")[0].note).toMatch(/medical/i);
  });
});

const habit = (id: string, done = false) =>
  ({ habit: { id }, status: { doneToday: done } }) as unknown as TodayHabit;

describe("pickHero", () => {
  const all = [habit("a"), habit("b"), habit("c", true)];
  it("prefers the daily plan, then the stack's next, then the first due", () => {
    const due = dueHabits(all, []);
    expect(pickHero(due, ["b"], { habit: { id: "a" } })?.habit.id).toBe("b");
    expect(pickHero(due, [], { habit: { id: "b" } })?.habit.id).toBe("b");
    expect(pickHero(due, [], null)?.habit.id).toBe("a");
  });
  it("skips skipped and done Habits, and is null when nothing is due", () => {
    expect(dueHabits(all, ["a"]).map((t) => t.habit.id)).toEqual(["b"]);
    expect(pickHero(dueHabits(all, ["a", "b"]), [], null)).toBeNull();
  });
});

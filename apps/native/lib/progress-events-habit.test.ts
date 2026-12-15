import { describe, expect, it } from "vitest";

import { eventAward } from "./progress-events";

describe("habit.done Award by level", () => {
  const base = {
    type: "habit.done",
    source: "habit:a",
    sourceId: "habit:a:d",
    atMillis: 1,
  } as const;
  it("Starter earns less XP than the full version", () => {
    const full = eventAward({ ...base, level: "full" })!;
    const starter = eventAward({ ...base, level: "starter" })!;
    expect(starter.xp).toBeLessThan(full.xp);
    expect(starter.points).toBeLessThan(full.points);
    expect(eventAward(base)).toEqual(full);
  });
});

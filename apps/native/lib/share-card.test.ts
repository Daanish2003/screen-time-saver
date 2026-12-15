import { describe, expect, it } from "vitest";

import { buildShareCard } from "./share-card";
import { MIN } from "./usage";

const stats = {
  level: 4,
  streak: 6,
  weekMs: 300 * MIN,
  previousWeekMs: 420 * MIN,
  wentBack: 9,
};

describe("buildShareCard", () => {
  it("week card shows streak, level and time saved against last week", () => {
    const c = buildShareCard("week", stats);
    expect(c.title).toBe("My week on Stillquest");
    expect(c.stats).toEqual([
      { label: "Streak", value: "6 days" },
      { label: "Level", value: "4" },
      { label: "Time saved", value: "2h 00m" },
    ]);
  });

  it("level card leads with the Level", () => {
    const c = buildShareCard("level", stats);
    expect(c.title).toBe("Level 4 on Stillquest");
    expect(c.stats.map((s) => s.label)).toEqual(["Streak", "Time saved"]);
  });

  it("never reports negative time saved and handles a 1-day streak", () => {
    const c = buildShareCard("week", { ...stats, weekMs: 500 * MIN, streak: 1 });
    expect(c.stats[0].value).toBe("1 day");
    expect(c.stats[2].value).toBe("0m");
  });

  it("describes the card for screen readers without naming any app", () => {
    const c = buildShareCard("week", stats);
    expect(c.a11y).toBe("My week on Stillquest. Streak 6 days. Level 4. Time saved 2h 00m.");
  });
});

import { describe, expect, it } from "vitest";

import { buildWidgetSummary } from "./widget";
import { widget } from "./wire";

describe("home screen widget summary", () => {
  it("mirrors Streak, Level and today's total time across apps", () => {
    const s = buildWidgetSummary({
      streak: 7,
      xp: 450, // level 3 starts at 400 XP
      today: [
        { day: "2026-01-02", pkg: "a", ms: 60_000, opens: 1 },
        { day: "2026-01-02", pkg: "b", ms: 120_000, opens: 2 },
      ],
      now: 99,
    });
    expect(s).toEqual({ streak: 7, level: 3, todayMs: 180_000, atMillis: 99 });
  });

  it("clamps bad inputs so the codec accepts them", () => {
    const s = buildWidgetSummary({ streak: -2, xp: -10, today: [], now: 1 });
    expect(s).toEqual({ streak: 0, level: 1, todayMs: 0, atMillis: 1 });
    expect(widget.parse(widget.encode(s))).toEqual(s);
  });
});

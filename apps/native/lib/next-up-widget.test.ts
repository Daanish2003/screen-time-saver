import { describe, expect, it } from "vitest";

import type { Habit, HabitLog } from "./habits";
import type { Measurement } from "./measurements";
import { buildNextUpWidget, NEXT_UP_REFRESH, secondsToMidnight } from "./next-up-widget";

const habit = (id: string, name: string, over: Partial<Habit> = {}): Habit => ({
  id,
  name,
  identityId: 1,
  areaId: "mind",
  cue: { kind: "none" },
  starter: "s",
  full: "f",
  activeDays: "1234567",
  reward: null,
  archivedAt: null,
  createdAt: 1,
  ...over,
});
const log = (habitId: string, day: string): HabitLog => ({
  habitId,
  day,
  level: "full",
  loggedAt: 1,
});
const num = (habitId: string, unit: string): Measurement => ({
  habitId,
  unit,
  cadence: "daily",
  direction: "maintain",
  target: null,
});
const TODAY = "2026-03-10";

describe("next up widget", () => {
  it("shows the next due Habit's name and its streak", () => {
    const w = buildNextUpWidget({
      habits: [habit("a", "Read")],
      logs: [log("a", "2026-03-09"), log("a", "2026-03-08")],
      measurements: [],
      today: TODAY,
    });
    expect(w).toEqual({ label: "Read", streak: 2, day: TODAY });
  });

  it("shows 'Next habit' for the journal Habit", () => {
    const w = buildNextUpWidget({
      habits: [habit("journal", "Write in my journal")],
      logs: [],
      measurements: [],
      today: TODAY,
    });
    expect(w.label).toBe("Next habit");
  });

  it("shows 'Next habit' for a weigh-in Habit, even renamed", () => {
    for (const unit of ["kg", "lb"]) {
      const w = buildNextUpWidget({
        habits: [habit("w", "Scale day")],
        logs: [],
        measurements: [num("w", unit)],
        today: TODAY,
      });
      expect(w.label).toBe("Next habit");
    }
  });

  it("carries only name, streak and day, never a Measurement value or journal text", () => {
    const w = buildNextUpWidget({
      habits: [habit("a", "Write words")],
      logs: [],
      measurements: [num("a", "words")],
      today: TODAY,
    });
    expect(Object.keys(w).sort()).toEqual(["day", "label", "streak"]);
  });

  it("says all done when nothing is due", () => {
    const w = buildNextUpWidget({
      habits: [habit("a", "Read")],
      logs: [log("a", TODAY)],
      measurements: [],
      today: TODAY,
    });
    expect(w).toEqual({ label: "All done today", streak: 0, day: TODAY });
  });

  it("refreshes on a Habit log and at midnight, never by polling", () => {
    expect(NEXT_UP_REFRESH).toEqual({ onHabitLog: true, atMidnight: true, pollMinutes: null });
  });

  it("counts seconds to the next local midnight", () => {
    expect(secondsToMidnight(new Date(2026, 2, 10, 23, 59, 0))).toBe(60);
  });
});

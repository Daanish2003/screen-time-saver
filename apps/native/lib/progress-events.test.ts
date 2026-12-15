import { describe, expect, it } from "vitest";

import { eventAward, identityScore, sourceStreak, type ProgressEvent } from "./progress-events";

const at = (day: string) => new Date(`${day}T12:00:00`).getTime();
const ev = (
  type: ProgressEvent["type"],
  source: string,
  day: string,
  sourceId = `${source}:${day}`,
): ProgressEvent => ({ type, source, sourceId, atMillis: at(day) });

describe("eventAward", () => {
  it("gives XP and Points for a Habit done, a Reset day and a resisted urge", () => {
    expect(eventAward(ev("habit.done", "habit:a", "2026-12-01"))).toEqual({
      reason: "HABIT_DONE",
      sourceId: "habit:a:2026-12-01",
      xp: 10,
      points: 5,
    });
    expect(eventAward(ev("reset.day", "reset", "2026-12-01"))?.reason).toBe("RESET_DAY");
    expect(eventAward(ev("urge.resisted", "reset", "2026-12-01", "u1"))?.reason).toBe(
      "URGE_RESISTED",
    );
  });

  it("gives nothing for events the Blocker already derives Awards from", () => {
    expect(eventAward(ev("block.goback", "blocker", "2026-12-01"))).toBeNull();
    expect(eventAward(ev("session.finished", "blocker", "2026-12-01"))).toBeNull();
  });
});

describe("identityScore", () => {
  const now = at("2026-12-31");
  it("counts votes cast in the last 30 days, across sources", () => {
    const events = [
      ev("habit.done", "habit:a", "2026-12-31"),
      ev("habit.done", "habit:b", "2026-12-31"),
      ev("urge.resisted", "reset", "2026-12-02", "u1"),
      ev("reset.day", "reset", "2026-12-01"), // the window is 30 days including today
    ];
    expect(identityScore(events, now)).toBe(3);
  });

  it("does not count Blocker events or double count a repeated sourceId", () => {
    const e = ev("habit.done", "habit:a", "2026-12-30");
    expect(identityScore([e, e, ev("block.goback", "blocker", "2026-12-30")], now)).toBe(1);
  });
});

describe("sourceStreak (never miss twice)", () => {
  const events = (days: string[]) => days.map((d) => ev("habit.done", "habit:a", d));
  const today = "2026-12-10";

  it("counts consecutive days, and today not yet done does not break it", () => {
    expect(sourceStreak(events(["2026-12-08", "2026-12-09"]), "habit:a", today)).toBe(2);
    expect(sourceStreak(events(["2026-12-08", "2026-12-09", today]), "habit:a", today)).toBe(3);
  });

  it("survives one missed day", () => {
    expect(sourceStreak(events(["2026-12-07", "2026-12-09", today]), "habit:a", today)).toBe(3);
  });

  it("breaks on the second miss in a row", () => {
    expect(sourceStreak(events(["2026-12-06", "2026-12-09", today]), "habit:a", today)).toBe(2);
  });

  it("is zero when the last two days were both missed", () => {
    expect(sourceStreak(events(["2026-12-05", "2026-12-06"]), "habit:a", today)).toBe(0);
  });

  it("only counts its own source", () => {
    expect(sourceStreak(events([today]), "habit:b", today)).toBe(0);
  });
});

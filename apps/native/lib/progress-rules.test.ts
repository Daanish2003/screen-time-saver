import { describe, expect, it } from "vitest";

import {
  areaStats,
  earnedAwards,
  identityScore,
  recoveryQuest,
  type ProgressEvent,
} from "./progress-events";
import { rankForXp } from "./rank";

const at = (day: string, h = 12) =>
  new Date(`${day}T${String(h).padStart(2, "0")}:00:00`).getTime();
const ev = (p: Partial<ProgressEvent> & { day: string }): ProgressEvent => {
  const { day, ...rest } = p;
  return {
    type: "habit.done",
    source: "habit:a",
    sourceId: `${rest.source ?? "habit:a"}:${day}:${rest.level ?? "full"}`,
    atMillis: at(day),
    ...rest,
  };
};
const xp = (events: ProgressEvent[]) => earnedAwards(events).reduce((s, a) => s + a.xp, 0);

describe("XP table and caps", () => {
  it("Habit earns 5 at Starter, 10 at Full", () => {
    expect(xp([ev({ day: "2026-12-01", level: "starter" })])).toBe(5);
    expect(xp([ev({ day: "2026-12-01", level: "full" })])).toBe(10);
  });

  it("a Habit earns once per day, even when logged twice", () => {
    expect(
      xp([ev({ day: "2026-12-01", level: "starter" }), ev({ day: "2026-12-01", level: "full" })]),
    ).toBe(5);
    expect(xp([ev({ day: "2026-12-01" }), ev({ day: "2026-12-02" })])).toBe(20);
    expect(xp([ev({ day: "2026-12-01" }), ev({ day: "2026-12-01", source: "habit:b" })])).toBe(20);
  });

  it("backfill earns no XP", () => {
    expect(xp([ev({ day: "2026-12-01", backfill: true })])).toBe(0);
  });

  it("Goal milestone 20 XP, at most one milestone a day", () => {
    const m = (id: string, day: string): ProgressEvent => ({
      type: "goal.milestone",
      source: "goal:g",
      sourceId: id,
      atMillis: at(day),
    });
    expect(xp([m("m1", "2026-12-01")])).toBe(20);
    expect(xp([m("m1", "2026-12-01"), m("m2", "2026-12-01")])).toBe(20);
    expect(xp([m("m1", "2026-12-01"), m("m2", "2026-12-02")])).toBe(40);
  });

  const fin = (created: string, done: string): ProgressEvent => ({
    type: "goal.finished",
    source: "goal:g",
    sourceId: "goal:g",
    atMillis: at(done),
    goalCreatedMillis: at(created),
  });
  it("Goal finished 100 XP, none when created and finished within 7 days", () => {
    expect(xp([fin("2026-11-01", "2026-12-01")])).toBe(100);
    expect(xp([fin("2026-11-23", "2026-12-01")])).toBe(100);
    expect(xp([fin("2026-11-24", "2026-12-01")])).toBe(0);
    expect(xp([fin("2026-11-25", "2026-12-01")])).toBe(0);
  });

  it("Review finished 15 XP, urge resisted 3 XP", () => {
    expect(
      xp([
        { type: "review.finished", source: "review", sourceId: "w1", atMillis: at("2026-12-01") },
      ]),
    ).toBe(15);
    expect(
      xp([{ type: "urge.resisted", source: "reset", sourceId: "u1", atMillis: at("2026-12-01") }]),
    ).toBe(3);
  });

  it("up to 3 mood check-ins a day count as one", () => {
    const mood = (id: string, h: number): ProgressEvent => ({
      type: "mood.checkin",
      source: "mood",
      sourceId: id,
      atMillis: at("2026-12-01", h),
    });
    expect(xp([mood("a", 8), mood("b", 12), mood("c", 18)])).toBe(5);
    expect(xp([mood("a", 8)])).toBe(5);
  });
});

describe("Rank", () => {
  it("maps total XP to Rank bands and never goes down as XP grows", () => {
    expect(rankForXp(0)).toBe("E");
    expect(rankForXp(10_000_000)).toBe("S");
    const order = "EDCBAS";
    let last = 0;
    for (let x = 0; x < 200_000; x += 97) {
      const i = order.indexOf(rankForXp(x));
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
    }
  });
});

describe("Area Stats", () => {
  it("is the Area's XP divided by 10, rounded", () => {
    const events = [
      ...["01", "02", "03"].map((d) => ev({ day: `2026-12-${d}`, area: "body" })),
      ev({ day: "2026-12-01", source: "habit:b", area: "mind", level: "starter" }),
      ev({ day: "2026-12-01", source: "habit:c" }),
    ];
    expect(areaStats(events)).toEqual({ body: 3, mind: 1 }); // 30 XP -> 3, 5 XP -> 0.5 -> 1
  });
});

describe("Identity score", () => {
  const now = at("2026-12-31");
  it("one vote per Habit per day, plus milestones and Journal entries, over 30 days", () => {
    const events: ProgressEvent[] = [
      ev({ day: "2026-12-30", level: "starter" }),
      ev({ day: "2026-12-30", level: "full" }), // same Habit, same day
      ev({ day: "2026-12-30", source: "habit:b" }),
      { type: "goal.milestone", source: "goal:g", sourceId: "m1", atMillis: at("2026-12-29") },
      {
        type: "journal.entry",
        source: "journal",
        sourceId: "j:2026-12-30",
        atMillis: at("2026-12-30"),
      },
      {
        type: "journal.entry",
        source: "journal",
        sourceId: "j:2026-11-01",
        atMillis: at("2026-11-01"),
      },
    ];
    expect(identityScore(events, now)).toBe(4);
  });
});

describe("recoveryQuest", () => {
  const today = "2026-12-10";
  it("offers a gentle quest after a missed day, none otherwise", () => {
    const done = (d: string) => ev({ day: d });
    expect(recoveryQuest([done("2026-12-08")], today)).not.toBeNull();
    expect(recoveryQuest([done("2026-12-09")], today)).toBeNull();
    expect(recoveryQuest([done("2026-12-08"), done(today)], today)).toBeNull();
    expect(recoveryQuest([], today)).toBeNull();
  });
  it("has no penalty or shame wording", () => {
    const q = recoveryQuest([ev({ day: "2026-12-08" })], today)!;
    expect(q.xp).toBeGreaterThanOrEqual(0);
    expect(`${q.title} ${q.description}`).not.toMatch(/miss|fail|lost|broke|shame|behind|penalt/i);
  });
});

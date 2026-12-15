import { describe, expect, it } from "vitest";

import { companionStage, companionStateFor, rewardEvents } from "./companion";

const NOW = 10_000_000;
const MIN = 60_000;
const base = { now: NOW, streak: 0, blocks: [], sessions: [] };

describe("companionStage", () => {
  it("grows with Level", () => {
    expect(companionStage(1)).toBe("kit");
    expect(companionStage(4)).toBe("kit");
    expect(companionStage(5)).toBe("fox");
    expect(companionStage(10)).toBe("elder");
  });
});

describe("companionStateFor", () => {
  it("rests when nothing recent happened", () => {
    expect(companionStateFor(base)).toBe("idle");
  });
  it("breathes while the block screen is up", () => {
    expect(companionStateFor({ ...base, onBlockScreen: true })).toBe("breathing");
  });
  it("is happy after going back from a block recently", () => {
    const blocks = [
      { atMillis: NOW - 5 * MIN, pkg: "a", outcome: "WENT_BACK" as const, reason: null },
    ];
    expect(companionStateFor({ ...base, blocks })).toBe("happy");
  });
  it("is not happy about a block that was continued past, or an old one", () => {
    const cont = [{ atMillis: NOW - MIN, pkg: "a", outcome: "CONTINUED" as const, reason: null }];
    const old = [
      { atMillis: NOW - 3 * 60 * MIN, pkg: "a", outcome: "WENT_BACK" as const, reason: null },
    ];
    expect(companionStateFor({ ...base, blocks: cont })).toBe("idle");
    expect(companionStateFor({ ...base, blocks: old })).toBe("idle");
  });
  it("is happy on a streak of 3 or more", () => {
    expect(companionStateFor({ ...base, streak: 2 })).toBe("idle");
    expect(companionStateFor({ ...base, streak: 3 })).toBe("happy");
  });
  it("celebrates a just-finished session, then settles to happy", () => {
    const s = (ago: number, outcome: "COMPLETED" | "ENDED_EARLY") => [
      {
        mode: "FOCUS" as const,
        startMillis: NOW - ago - 25 * MIN,
        plannedMillis: 25 * MIN,
        actualMillis: 25 * MIN,
        outcome,
      },
    ];
    expect(companionStateFor({ ...base, sessions: s(MIN, "COMPLETED") })).toBe("celebrating");
    expect(companionStateFor({ ...base, sessions: s(30 * MIN, "COMPLETED") })).toBe("happy");
    expect(companionStateFor({ ...base, sessions: s(MIN, "ENDED_EARLY") })).toBe("idle");
  });
  it("celebrates a level-up or badge flagged by the caller, and beats breathing", () => {
    expect(companionStateFor({ ...base, celebrating: true })).toBe("celebrating");
    expect(companionStateFor({ ...base, celebrating: true, onBlockScreen: true })).toBe(
      "celebrating",
    );
  });
});

describe("rewardEvents", () => {
  const snap = (level: number, badges: string[], finishedSessions: number) => ({
    level,
    badges,
    finishedSessions,
  });
  it("reports nothing on first load (no previous snapshot)", () => {
    expect(rewardEvents(null, snap(3, ["a"], 4))).toEqual([]);
  });
  it("reports nothing when unchanged", () => {
    expect(rewardEvents(snap(2, ["a"], 1), snap(2, ["a"], 1))).toEqual([]);
  });
  it("reports level-up, new badges and finished sessions", () => {
    expect(rewardEvents(snap(2, ["a"], 1), snap(3, ["a", "b"], 2))).toEqual([
      "LEVEL_UP",
      "BADGE",
      "SESSION_FINISHED",
    ]);
  });
});

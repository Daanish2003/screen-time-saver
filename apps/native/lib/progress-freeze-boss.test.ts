import { describe, expect, it } from "vitest";

import type { SessionRecordRow } from "./focus";
import { FREEZE_BUY, FREEZE_COST } from "./freeze";
import { evaluateProgress, type Award, type ProgressInput } from "./progress";
import { MIN } from "./usage";

const at = (day: string, h = 12) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const limit = { kind: "minutes" as const, value: 60, pkgs: ["a.b"] };
const over = (day: string) => ({ day, pkg: "a.b", ms: 90 * MIN, opens: 1 });
const buy = (day: string): Award => ({
  id: "buy",
  atMillis: at(day),
  xp: 0,
  points: -FREEZE_COST,
  reason: FREEZE_BUY,
  sourceId: "buy",
});
function input(o: Partial<ProgressInput> = {}): ProgressInput {
  return {
    now: at("2026-03-12"), // a Thursday
    firstDay: "2026-03-01",
    limits: [limit],
    usage: [over("2026-03-10")],
    sessions: [],
    pausePeriods: [],
    awards: [],
    unlockedBadges: [],
    ...o,
  };
}

describe("Streak freeze", () => {
  it("a missed day breaks the Streak without a token", () => {
    expect(evaluateProgress(input()).streak).toBe(2); // 11th and 12th
  });
  it("a token keeps the Streak through the missed day and is spent in the ledger", () => {
    const r = evaluateProgress(input({ awards: [buy("2026-03-05")] }));
    expect(r.streak).toBe(11); // 1st..12th minus the frozen 10th
    expect(r.newAwards).toContainEqual({
      reason: "FREEZE_USE",
      sourceId: "day:2026-03-10",
      xp: 0,
      points: 0,
    });
    expect(r.freezes).toBe(0);
    expect(r.frozenDays).toEqual(["2026-03-10"]);
  });
  it("tokens still held are reported", () => {
    expect(evaluateProgress(input({ awards: [buy("2026-03-05")], usage: [] })).freezes).toBe(1);
  });
  it("buying lowers the Points balance", () => {
    const r = evaluateProgress(input({ limits: [], awards: [buy("2026-03-05")] }));
    expect(r.points).toBe(-FREEZE_COST);
    expect(r.xp).toBe(0);
  });
});

describe("weekly boss in evaluateProgress", () => {
  const sess = (day: string, min: number): SessionRecordRow => ({
    mode: "FOCUS",
    startMillis: at(day, 9),
    plannedMillis: min * MIN,
    actualMillis: min * MIN,
    outcome: "COMPLETED",
  });
  it("reports this week's boss and awards it once beaten", () => {
    const fresh = evaluateProgress(input({ usage: [] }));
    expect(fresh.boss.week).toBe("2026-03-09");
    expect(fresh.boss.defeated).toBe(false);
    const won = evaluateProgress(
      input({
        usage: [],
        sessions: ["2026-03-09", "2026-03-10", "2026-03-11"].flatMap((d) => [
          sess(d, 90),
          sess(d, 90),
          sess(d, 90),
        ]),
      }),
    );
    expect(won.boss.defeated).toBe(true);
    expect(won.newAwards.filter((a) => a.reason === "BOSS")).toHaveLength(1);
  });
});

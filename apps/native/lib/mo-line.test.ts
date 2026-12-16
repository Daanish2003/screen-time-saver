// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { claimMoLine, MO_COPY, moLineFor, pickMoEvent } from "./mo-line";

function fresh(): SqlDb {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  return {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
}

describe("pickMoEvent", () => {
  it("says nothing when nothing happened", () => {
    expect(pickMoEvent([])).toBeNull();
  });
  it("prefers a Goal, then a recovery, then finishing Next up", () => {
    expect(pickMoEvent(["next-up", "recovered", "goal"])).toBe("goal");
    expect(pickMoEvent(["next-up", "recovered"])).toBe("recovered");
    expect(pickMoEvent(["next-up"])).toBe("next-up");
  });
});

describe("moLineFor", () => {
  it("varies by Area", () => {
    const lines = ["body", "mind", "craft", "people", "money"].map((a) => moLineFor("next-up", a));
    expect(new Set(lines).size).toBe(5);
  });
  it("falls back to a general line for a custom Area", () => {
    expect(moLineFor("goal", "my-own-area")).toBe(MO_COPY.goal.general);
  });
  it("never shames or punishes", () => {
    const banned =
      /\b(fail|failed|lazy|late|behind|should|guilt|ashamed|lost|broke|punish|miss|missed)\b/i;
    for (const byEvent of Object.values(MO_COPY)) {
      for (const text of Object.values(byEvent)) expect(text).not.toMatch(banned);
    }
  });
});

describe("claimMoLine", () => {
  it("allows one line a day", async () => {
    const db = fresh();
    expect(await claimMoLine(db, "2026-12-16")).toBe(true);
    expect(await claimMoLine(db, "2026-12-16")).toBe(false);
    expect(await claimMoLine(db, "2026-12-17")).toBe(true);
  });
});

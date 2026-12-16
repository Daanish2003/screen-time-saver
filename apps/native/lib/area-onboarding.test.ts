// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { loadAreas } from "./area-store";
import type { AreaId } from "./areas";
import {
  AREA_TEMPLATES,
  completeAreaOnboarding,
  DEFAULT_IDENTITY,
  nextOnboardingStep,
  pickNote,
  type AreaPick,
} from "./area-onboarding";
import { NOT_A_MEDICAL_DEVICE } from "./weight";
import { MIGRATIONS } from "./db/migrations";
import type { SqlDb } from "./db/sql-writer";
import { getIdentity, loadHabits } from "./habit-store";

function open() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  return db;
}

const pick = (areaId: string, i = 0, identityLine?: string): AreaPick => ({
  areaId,
  template: AREA_TEMPLATES[areaId as AreaId][i],
  identityLine,
});

let n = 0;
const ids = () => `id${++n}`;

describe("onboarding order", () => {
  it("shows the Area picker first, then blocker setup, then nothing", () => {
    expect(nextOnboardingStep({ areasDone: false, blockerDone: false })).toBe("areas");
    expect(nextOnboardingStep({ areasDone: false, blockerDone: true })).toBe("areas");
    expect(nextOnboardingStep({ areasDone: true, blockerDone: false })).toBe("blocker");
    expect(nextOnboardingStep({ areasDone: true, blockerDone: true })).toBeNull();
  });
});

describe("completeAreaOnboarding", () => {
  it("offers editable templates for every default Area", () => {
    for (const id of ["body", "mind", "craft", "people", "money"] as AreaId[]) {
      expect(AREA_TEMPLATES[id].length).toBeGreaterThan(0);
      for (const t of AREA_TEMPLATES[id]) expect(t.starter.length).toBeGreaterThan(0);
    }
  });

  it("creates one Habit per picked Area in that Area, under the Identity", async () => {
    const db = open();
    const r = await completeAreaOnboarding(
      db,
      { identity: "I am someone who shows up", picks: [pick("body"), pick("craft", 1)] },
      10,
      ids,
    );
    expect(r.ok).toBe(true);
    expect((await getIdentity(db))?.text).toBe("I am someone who shows up");
    const habits = await loadHabits(db);
    expect(habits.map((h) => h.areaId).sort()).toEqual(["body", "craft"]);
  });

  it("applies the owner's edits to a template", async () => {
    const db = open();
    const p = pick("mind");
    p.template = { ...p.template, name: "Read my own book", starter: "Open it" };
    await completeAreaOnboarding(db, { identity: "I read", picks: [p] }, 10, ids);
    const [h] = await loadHabits(db);
    expect(h.name).toBe("Read my own book");
    expect(h.starter).toBe("Open it");
  });

  it("rejects zero or more than three Areas and creates nothing", async () => {
    const db = open();
    const none = await completeAreaOnboarding(db, { identity: "x", picks: [] }, 1, ids);
    const four = await completeAreaOnboarding(
      db,
      { identity: "x", picks: ["body", "mind", "craft", "people"].map((a) => pick(a)) },
      1,
      ids,
    );
    expect(none.ok).toBe(false);
    expect(four.ok).toBe(false);
    expect(await loadHabits(db)).toHaveLength(0);
  });

  it("rejects the same Area twice (one template each)", async () => {
    const db = open();
    const r = await completeAreaOnboarding(
      db,
      { identity: "x", picks: [pick("body", 0), pick("body", 1)] },
      1,
      ids,
    );
    expect(r.ok).toBe(false);
    expect(await loadHabits(db)).toHaveLength(0);
  });

  it("stores an optional Identity line per Area and leaves others empty", async () => {
    const db = open();
    await completeAreaOnboarding(
      db,
      { identity: "I grow", picks: [pick("body", 0, " I am someone who moves "), pick("mind")] },
      1,
      ids,
    );
    const areas = await loadAreas(db);
    expect(areas.find((a) => a.id === "body")?.identityLine).toBe("I am someone who moves");
    expect(areas.find((a) => a.id === "mind")?.identityLine).toBeNull();
  });

  it("starts without an Identity: the Habit is created under the default Identity", async () => {
    const db = open();
    const r = await completeAreaOnboarding(db, { identity: "  ", picks: [pick("body")] }, 1, ids);
    expect(r.ok).toBe(true);
    expect((await getIdentity(db))?.text).toBe(DEFAULT_IDENTITY);
    expect(await loadHabits(db)).toHaveLength(1);
  });
});

describe("pickNote", () => {
  it("shows the not-a-medical-device line for Body only", () => {
    expect(pickNote("body")).toBe(NOT_A_MEDICAL_DEVICE);
    expect(pickNote("mind")).toBeNull();
  });
});

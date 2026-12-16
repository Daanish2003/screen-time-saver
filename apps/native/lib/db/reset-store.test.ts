import type { SqlDb } from "./sql-writer";
// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./migrations";
import {
  abandonProgram,
  activeProgram,
  addTrigger,
  listTriggers,
  logUrge,
  markDay,
  recentUrges,
  settleFinishedProgram,
  slipOnBlockEvent,
  slipOnPass,
  startProgram,
} from "./reset-store";

function setup() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  let n = 0;
  const newId = () => `id${++n}`;
  const q = (sql: string) => raw.prepare(sql).all() as any[];
  return { raw, db, newId, q };
}

const D1 = Date.parse("2026-12-01T10:00:00");
const start = (s: ReturnType<typeof setup>, length: 3 | 7 | 14 = 3) =>
  startProgram(s.db, { length, pkgs: ["com.x"], replacement: "walk" }, D1, s.newId);

describe("starting a program", () => {
  it("stores it active, starting today", async () => {
    const s = setup();
    const p = await start(s);
    expect(p).toMatchObject({ length: 3, start: "2026-12-01", status: "active", pkgs: ["com.x"] });
    expect(await activeProgram(s.db)).toEqual(p);
  });

  it("allows only one active program at a time", async () => {
    const s = setup();
    await start(s);
    await expect(start(s)).rejects.toThrow(/already/i);
  });

  it("rejects an unsupported length", async () => {
    const s = setup();
    await expect(start(s, 5 as any)).rejects.toThrow();
  });
});

describe("marking days", () => {
  it("a held day records a reset.day progress event and an Award", async () => {
    const s = setup();
    const p = await start(s);
    expect(await markDay(s.db, p, "2026-12-01", "held", D1)).toBe(true);
    expect(s.q("SELECT * FROM progress_event")).toMatchObject([
      { type: "reset.day", source: "reset", source_id: `reset:${p.id}:2026-12-01` },
    ]);
    expect(s.q("SELECT reason FROM award")).toEqual([{ reason: "RESET_DAY" }]);
  });

  it("a slipped day is stored but earns nothing, and does not end the program", async () => {
    const s = setup();
    const p = await start(s);
    await markDay(s.db, p, "2026-12-01", "slipped", D1);
    expect(s.q("SELECT result FROM reset_day")).toEqual([{ result: "slipped" }]);
    expect(s.q("SELECT * FROM progress_event")).toHaveLength(0);
    expect((await activeProgram(s.db))?.status).toBe("active");
  });

  it("a day is marked once; the first result stands", async () => {
    const s = setup();
    const p = await start(s);
    await markDay(s.db, p, "2026-12-01", "slipped", D1);
    expect(await markDay(s.db, p, "2026-12-01", "held", D1)).toBe(false);
    expect(s.q("SELECT result FROM reset_day")).toEqual([{ result: "slipped" }]);
  });

  it("ignores dates outside the program", async () => {
    const s = setup();
    const p = await start(s);
    expect(await markDay(s.db, p, "2026-12-09", "held", D1)).toBe(false);
    expect(s.q("SELECT * FROM reset_day")).toHaveLength(0);
  });

  it("completes a program with slips once the last day is marked, with a Badge and bonus", async () => {
    const s = setup();
    const p = await start(s);
    await markDay(s.db, p, "2026-12-01", "slipped", D1);
    await markDay(s.db, p, "2026-12-02", "held", D1);
    expect((await activeProgram(s.db))?.status).toBe("active");
    await markDay(s.db, p, "2026-12-03", "slipped", D1);
    expect(await activeProgram(s.db)).toBeNull();
    expect(s.q("SELECT status FROM reset_program")).toEqual([{ status: "completed" }]);
    expect(s.q("SELECT badge_id FROM badge_unlocked")).toEqual([{ badge_id: "reset-complete" }]);
    expect(s.q("SELECT reason FROM award WHERE reason = 'RESET_COMPLETE'")).toHaveLength(1);
  });
});

describe("ending a program", () => {
  it("abandoning keeps the history and earns nothing", async () => {
    const s = setup();
    const p = await start(s);
    await abandonProgram(s.db, p.id, D1);
    expect(await activeProgram(s.db)).toBeNull();
    expect(s.q("SELECT status FROM reset_program")).toEqual([{ status: "abandoned" }]);
    expect(s.q("SELECT * FROM badge_unlocked")).toHaveLength(0);
  });

  it("a new program can start after one ends", async () => {
    const s = setup();
    const p = await start(s);
    await abandonProgram(s.db, p.id, D1);
    await expect(start(s, 7)).resolves.toMatchObject({ length: 7 });
  });
});

describe("Urge log", () => {
  const base = { trigger: "Boredom", intensity: 3, note: null, pkg: "com.x", site: null };

  it("saves Trigger, intensity and outcome", async () => {
    const s = setup();
    await logUrge(s.db, { ...base, outcome: "gave_in" }, D1, s.newId);
    expect(await recentUrges(s.db)).toEqual([
      {
        id: "id1",
        loggedAt: D1,
        trigger: "Boredom",
        intensity: 3,
        outcome: "gave_in",
        note: null,
        pkg: "com.x",
        site: null,
      },
    ]);
    expect(s.q("SELECT * FROM award")).toHaveLength(0); // giving in earns nothing and loses nothing
  });

  it("saves the Site domain and counts a resisted Site Urge the same as an app one", async () => {
    const s = setup();
    await logUrge(
      s.db,
      { ...base, pkg: null, site: "reddit.com", outcome: "resisted" },
      D1,
      s.newId,
    );
    expect(await recentUrges(s.db)).toMatchObject([{ pkg: null, site: "reddit.com" }]);
    expect(s.q("SELECT type FROM progress_event")).toEqual([{ type: "urge.resisted" }]);
    expect(s.q("SELECT reason FROM award")).toEqual([{ reason: "URGE_RESISTED" }]);
  });

  it("resisting records an urge.resisted event with small XP", async () => {
    const s = setup();
    await logUrge(s.db, { ...base, outcome: "resisted" }, D1, s.newId);
    expect(s.q("SELECT type, source FROM progress_event")).toEqual([
      { type: "urge.resisted", source: "reset" },
    ]);
    expect(s.q("SELECT reason FROM award")).toEqual([{ reason: "URGE_RESISTED" }]);
  });

  it("rejects an intensity outside 1 to 5", async () => {
    const s = setup();
    await expect(
      logUrge(s.db, { ...base, intensity: 6, outcome: "resisted" }, D1, s.newId),
    ).rejects.toThrow();
  });

  it("a free text Trigger is remembered and listed after the presets", async () => {
    const s = setup();
    await logUrge(s.db, { ...base, trigger: "Commute", outcome: "resisted" }, D1, s.newId);
    await addTrigger(s.db, "Commute", D1); // already known: no duplicate
    await addTrigger(s.db, "Boredom", D1); // a preset: not stored
    const t = await listTriggers(s.db);
    expect(t.slice(0, 2)).toEqual(["Boredom", "Stress"]);
    expect(t.filter((x) => x === "Commute")).toHaveLength(1);
    expect(t[t.length - 1]).toBe("Commute");
    expect(s.q("SELECT name FROM urge_trigger")).toEqual([{ name: "Commute" }]);
  });
});

describe("settling a program whose last day passed", () => {
  it("completes it with Badge, bonus and rules removed, even with the last day unmarked", async () => {
    const s = setup();
    const p = await start(s);
    await markDay(s.db, p, "2026-12-01", "held", D1);
    const mid = Date.parse("2026-12-03T10:00:00");
    expect(await settleFinishedProgram(s.db, mid)).toBeNull(); // last day, not yet over
    expect(s.q("SELECT * FROM block")).toHaveLength(1);
    const after = Date.parse("2026-12-04T09:00:00");
    expect((await settleFinishedProgram(s.db, after))?.id).toBe(p.id);
    expect(await activeProgram(s.db)).toBeNull();
    expect(s.q("SELECT status FROM reset_program")).toEqual([{ status: "completed" }]);
    expect(s.q("SELECT badge_id FROM badge_unlocked")).toEqual([{ badge_id: "reset-complete" }]);
    expect(s.q("SELECT * FROM block")).toHaveLength(0);
    expect(await settleFinishedProgram(s.db, after)).toBeNull();
    expect(s.q("SELECT reason FROM award WHERE reason = 'RESET_COMPLETE'")).toHaveLength(1);
  });
});

describe("Reset programs with Sites", () => {
  const withSites = (s: ReturnType<typeof setup>, extra = {}) =>
    startProgram(
      s.db,
      { length: 3, pkgs: ["com.x"], sites: ["reddit.com"], ...extra },
      D1,
      s.newId,
    );

  it("stores the Sites with the program and blocks the ones not yet Sites", async () => {
    const s = setup();
    const p = await withSites(s);
    expect(p).toMatchObject({ pkgs: ["com.x"], sites: ["reddit.com"] });
    expect(await activeProgram(s.db)).toEqual(p);
    expect(s.q("SELECT domain FROM site")).toEqual([{ domain: "reddit.com" }]);
  });

  it("writes a Schedule per cut app and Site, keyed by package or domain", async () => {
    const s = setup();
    await withSites(s, { schedule: { days: [1], startMin: 0, endMin: 60, mode: "FOCUS" } });
    expect(s.q("SELECT pkg FROM schedule ORDER BY pkg")).toEqual([
      { pkg: "com.x" },
      { pkg: "reddit.com" },
    ]);
  });

  it("ending the program removes the Sites it added but keeps ones the owner already had", async () => {
    const s = setup();
    s.raw.exec("INSERT INTO site (domain, updated_at) VALUES ('mine.com', 1)");
    const p = await withSites(s, { sites: ["reddit.com", "mine.com"] });
    await abandonProgram(s.db, p.id, D1);
    expect(s.q("SELECT domain FROM site")).toEqual([{ domain: "mine.com" }]);
  });
});

describe("a Pass counts as a slip", () => {
  const AT = Date.parse("2026-12-02T09:00:00");

  it("a Pass on a cut Site marks that day slipped, and the program carries on", async () => {
    const s = setup();
    await startProgram(s.db, { length: 3, sites: ["reddit.com"] }, D1, s.newId);
    expect(await slipOnPass(s.db, "reddit.com", AT)).toBe(true);
    expect(s.q("SELECT date, result FROM reset_day")).toEqual([
      { date: "2026-12-02", result: "slipped" },
    ]);
    expect(await activeProgram(s.db)).not.toBeNull();
  });

  it("a Pass on a cut app slips too", async () => {
    const s = setup();
    await start(s);
    expect(await slipOnPass(s.db, "com.x", AT)).toBe(true);
  });

  it("a Pass on something the program does not cut changes nothing", async () => {
    const s = setup();
    await start(s);
    expect(await slipOnPass(s.db, "other.com", AT)).toBe(false);
    expect(s.q("SELECT * FROM reset_day")).toEqual([]);
  });

  it("a Pass on a Site in the cut Group slips", async () => {
    const s = setup();
    s.raw.exec("INSERT INTO app_group (id, name, updated_at) VALUES ('g', 'Adult', 1)");
    s.raw.exec("INSERT INTO site (domain, group_id, updated_at) VALUES ('a.com', 'g', 1)");
    await startProgram(s.db, { length: 3, groupId: "g" }, D1, s.newId);
    expect(await slipOnPass(s.db, "a.com", AT)).toBe(true);
  });

  it("only a Pass (CONTINUED) slips; going back never does, and a second Pass that day adds nothing", async () => {
    const s = setup();
    await start(s);
    expect(await slipOnBlockEvent(s.db, { pkg: "com.x", outcome: "WENT_BACK", atMillis: AT })).toBe(false);
    expect(s.q("SELECT * FROM reset_day")).toEqual([]);
    expect(await slipOnBlockEvent(s.db, { pkg: "com.x", outcome: "CONTINUED", atMillis: AT })).toBe(true);
    expect(await slipOnBlockEvent(s.db, { pkg: "com.x", outcome: "CONTINUED", atMillis: AT + 1000 })).toBe(false);
    expect(s.q("SELECT result FROM reset_day")).toEqual([{ result: "slipped" }]);
  });

  it("does nothing without an active program, and an already marked day stands", async () => {
    const s = setup();
    expect(await slipOnPass(s.db, "reddit.com", AT)).toBe(false);
    const p = await startProgram(s.db, { length: 7, sites: ["reddit.com"] }, D1, s.newId);
    await markDay(s.db, p, "2026-12-02", "held", AT);
    expect(await slipOnPass(s.db, "reddit.com", AT)).toBe(false);
    expect(s.q("SELECT result FROM reset_day")).toEqual([{ result: "held" }]);
  });
});

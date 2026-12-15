import type { SqlDb } from "./sql-writer";
// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./migrations";
import { abandonProgram, markDay, startProgram } from "./reset-store";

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
type S = ReturnType<typeof setup>;

const D1 = Date.parse("2026-12-01T10:00:00");
const sched = { days: [1, 2, 3, 4, 5, 6, 7], startMin: 1320, endMin: 360, mode: "FOCUS" as const };
const blocks = (s: S) => s.q("SELECT pkg FROM block ORDER BY pkg").map((r) => r.pkg);

describe("Blocker rules written by a Reset program (#77)", () => {
  it("writes a Block and a Schedule per chosen app and records exactly what it created", async () => {
    const s = setup();
    const p = await startProgram(
      s.db,
      { length: 3, pkgs: ["com.a", "com.b"], schedule: sched },
      D1,
      s.newId,
    );
    expect(blocks(s)).toEqual(["com.a", "com.b"]);
    expect(s.q("SELECT pkg, mode, start_min FROM schedule ORDER BY pkg")).toEqual([
      { pkg: "com.a", mode: "FOCUS", start_min: 1320 },
      { pkg: "com.b", mode: "FOCUS", start_min: 1320 },
    ]);
    expect(s.q(`SELECT kind FROM reset_created WHERE program_id = '${p.id}'`)).toHaveLength(4);
    expect(p.scheduleId).not.toBeNull();
  });

  it("a Group gets one Schedule; its Blocks and the Group are never removed", async () => {
    const s = setup();
    s.raw.exec("INSERT INTO app_group (id, name, updated_at) VALUES ('g1','Social',1)");
    s.raw.exec("INSERT INTO block (pkg, label, group_id, updated_at) VALUES ('com.g','G','g1',1)");
    const p = await startProgram(s.db, { length: 3, groupId: "g1", schedule: sched }, D1, s.newId);
    expect(s.q("SELECT group_id FROM schedule")).toEqual([{ group_id: "g1" }]);
    await abandonProgram(s.db, p.id, D1);
    expect(s.q("SELECT * FROM schedule")).toHaveLength(0);
    expect(blocks(s)).toEqual(["com.g"]);
    expect(s.q("SELECT * FROM app_group")).toHaveLength(1);
  });

  it("writes no Schedule when none is chosen", async () => {
    const s = setup();
    await startProgram(s.db, { length: 3, pkgs: ["com.a"] }, D1, s.newId);
    expect(s.q("SELECT * FROM schedule")).toHaveLength(0);
  });

  it("abandoning removes its own Blocks and Schedules only", async () => {
    const s = setup();
    s.raw.exec(
      "INSERT INTO block (pkg, label, group_id, updated_at) VALUES ('com.own',NULL,NULL,1)",
    );
    s.raw.exec(
      "INSERT INTO schedule (id, days, start_min, end_min, mode, pkg, enabled, updated_at) VALUES ('mine','12',60,120,'FOCUS','com.own',1,1)",
    );
    const p = await startProgram(
      s.db,
      { length: 3, pkgs: ["com.a"], schedule: sched },
      D1,
      s.newId,
    );
    await abandonProgram(s.db, p.id, D1);
    expect(blocks(s)).toEqual(["com.own"]);
    expect(s.q("SELECT id FROM schedule")).toEqual([{ id: "mine" }]);
    expect(s.q("SELECT * FROM reset_created")).toHaveLength(0);
  });

  it("a chosen Block that already existed is kept when the program ends", async () => {
    const s = setup();
    s.raw.exec("INSERT INTO block (pkg, label, group_id, updated_at) VALUES ('com.a','A',NULL,1)");
    const p = await startProgram(
      s.db,
      { length: 3, pkgs: ["com.a", "com.b"], schedule: sched },
      D1,
      s.newId,
    );
    expect(s.q("SELECT ref FROM reset_created WHERE kind = 'block'")).toEqual([{ ref: "com.b" }]);
    await abandonProgram(s.db, p.id, D1);
    expect(blocks(s)).toEqual(["com.a"]);
    expect(s.q("SELECT * FROM schedule")).toHaveLength(0);
  });

  it("completing removes the rules too", async () => {
    const s = setup();
    const p = await startProgram(
      s.db,
      { length: 3, pkgs: ["com.a"], schedule: sched },
      D1,
      s.newId,
    );
    for (const d of ["2026-12-01", "2026-12-02", "2026-12-03"]) {
      await markDay(s.db, p, d, "held", D1);
    }
    expect(blocks(s)).toEqual([]);
    expect(s.q("SELECT * FROM schedule")).toHaveLength(0);
  });

  it("removing a created Block also removes its Habit gate", async () => {
    const s = setup();
    const p = await startProgram(s.db, { length: 3, pkgs: ["com.a"] }, D1, s.newId);
    s.raw.exec("INSERT INTO identity VALUES (1,'I am calm',1,1)");
    s.raw.exec(
      "INSERT INTO habit (id, name, identity_id, cue_kind, starter, full_version, active_days, created_at, updated_at) VALUES ('h','H',1,'none','s','f','1234567',1,1)",
    );
    s.raw.exec("INSERT INTO block_gate (pkg, habit_id) VALUES ('com.a','h')");
    await abandonProgram(s.db, p.id, D1);
    expect(s.q("SELECT * FROM block_gate")).toHaveLength(0);
  });

  it("is safe to end twice", async () => {
    const s = setup();
    const p = await startProgram(s.db, { length: 3, pkgs: ["com.a"] }, D1, s.newId);
    await abandonProgram(s.db, p.id, D1);
    await abandonProgram(s.db, p.id, D1);
    expect(blocks(s)).toEqual([]);
  });
});

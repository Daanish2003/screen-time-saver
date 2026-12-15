// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import {
  EXPORT_FORMAT_VERSION,
  EXPORT_TABLES,
  exportData,
  importData,
  type ExportDb,
} from "./data-export";
import { MIGRATIONS } from "./migrations";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: ExportDb = {
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    exec: async (sql) => void raw.exec(sql),
  };
  return { raw, db };
}

async function seed(db: ExportDb) {
  const q = (sql: string) => db.run(sql);
  await q("INSERT INTO app_group VALUES ('g1','Social',10)");
  await q("INSERT INTO block VALUES ('com.x','X','g1',10)");
  await q("INSERT INTO limit_rule VALUES ('l1','minutes',30,NULL,NULL,'g1',10)");
  await q("INSERT INTO schedule VALUES ('s1','12345',60,120,'FOCUS','com.x',NULL,1,10)");
  await q(
    "INSERT INTO award (id,at_millis,xp,points,reason,source_id) VALUES ('a1',5,10,7,'DAY','d1')",
  );
  await q("INSERT INTO badge_unlocked VALUES ('b1',5)");
  await q("INSERT INTO reward VALUES ('r1','Coffee',5,0,1)");
  await q("INSERT INTO setting VALUES ('pass_minutes','7')");
  await q("INSERT INTO setting VALUES ('exempt_owner','com.bank')");
  await q("INSERT INTO boss_progress VALUES ('bp1','2026-12-14','boss',3,5,NULL,10)");
  await q("INSERT INTO intent_note VALUES ('n1',5,'com.x','just a minute',10)");
  await q("INSERT INTO block_event VALUES (5,'com.x','CONTINUED','Bored')");
  await q("INSERT INTO pause_period VALUES (1,2)");
  await q("INSERT INTO stay VALUES (1,2,'com.x')");
  await q("INSERT INTO daily_usage VALUES ('2026-12-01','com.x',60000,2)");
  await q("INSERT INTO focus_session VALUES (1,'FOCUS','manual',60000,60000,'COMPLETED')");
  await q("INSERT INTO nudge VALUES (5,'com.x','OPENS','ACCEPTED',0)");
  await q("INSERT INTO progress_event VALUES ('habit.done','habit:a','habit:a:2026-12-01',5)");
  await q(
    "INSERT INTO reset_program VALUES ('rp1',7,'2026-12-01','g1','[\"com.x\"]',NULL,'walk','active',10)",
  );
  await q("INSERT INTO reset_day VALUES ('rp1','2026-12-01','slipped')");
  await q("INSERT INTO reset_created VALUES ('rp1','block','com.x')");
  await q("INSERT INTO urge VALUES ('u1',5,'Boredom',3,'resisted','late','com.x')");
  await q("INSERT INTO urge_trigger VALUES ('Commute',5)");
  await q("INSERT INTO identity VALUES (1,'I am a runner',5,5)");
  await q(
    "INSERT INTO habit VALUES ('h1','Run',1,'time','07:00','Put on shoes','Run 30 min','12345','Coffee',NULL,5,5)",
  );
  await q("INSERT INTO habit_log VALUES ('h1','2026-12-01','starter',5)");
  await q("INSERT INTO block_gate VALUES ('com.x','h1')");
  await q("INSERT INTO weekly_review VALUES ('2026-11-30','Start smaller',6,6)");
  await q("INSERT INTO weekly_review_choice VALUES ('2026-11-30','h1','shrink')");
  await q("INSERT INTO habit_reminder VALUES ('h1',1,7)");
}

const dump = (raw: any) =>
  Object.fromEntries(
    EXPORT_TABLES.map((t) => [t.name, raw.prepare(`SELECT * FROM ${t.name}`).all()]),
  );

describe("export list", () => {
  it("covers every table the migrations create", () => {
    const { raw } = fresh();
    const tables: string[] = raw
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r: any) => r.name);
    expect(EXPORT_TABLES.map((t) => t.name).sort()).toEqual(tables.sort());
  });
});

describe("export and import", () => {
  it("round-trips every table into a fresh database", async () => {
    const a = fresh();
    await seed(a.db);
    const file = JSON.parse(await exportData(a.db, 123));
    expect(file.formatVersion).toBe(EXPORT_FORMAT_VERSION);
    expect(file.tables.award).toHaveLength(1);
    const b = fresh();
    await importData(b.db, JSON.stringify(file));
    expect(dump(b.raw)).toEqual(dump(a.raw));
  });

  it("end to end: every table has data, survives export, JSON text and import unchanged", async () => {
    const a = fresh();
    await seed(a.db);
    const before = dump(a.raw);
    for (const t of EXPORT_TABLES) expect(before[t.name].length, t.name).toBeGreaterThan(0);
    const text = await exportData(a.db, 99);
    const b = fresh();
    await importData(b.db, text);
    expect(dump(b.raw)).toEqual(before);
    // Re-exporting the imported database gives the same tables.
    expect(JSON.parse(await exportData(b.db, 99)).tables).toEqual(JSON.parse(text).tables);
  });

  it("is idempotent when imported twice", async () => {
    const a = fresh();
    await seed(a.db);
    const text = await exportData(a.db, 1);
    const b = fresh();
    await importData(b.db, text);
    await importData(b.db, text);
    expect(dump(b.raw)).toEqual(dump(a.raw));
  });

  it("merges by updated_at: newer wins, older does not overwrite", async () => {
    const a = fresh();
    await seed(a.db);
    const text = await exportData(a.db, 1);
    const b = fresh();
    await b.db.run("INSERT INTO app_group VALUES ('g1','Newer',20)");
    await importData(b.db, text);
    expect(b.raw.prepare("SELECT name FROM app_group").get().name).toBe("Newer");
    await a.db.run("UPDATE app_group SET name='Newest', updated_at=30");
    await importData(b.db, await exportData(a.db, 2));
    expect(b.raw.prepare("SELECT name FROM app_group").get().name).toBe("Newest");
    expect(b.raw.prepare("SELECT COUNT(*) AS c FROM block").get().c).toBe(1);
  });

  it("keeps existing rows and the append-only ledger intact", async () => {
    const a = fresh();
    await seed(a.db);
    const b = fresh();
    await b.db.run(
      "INSERT INTO award (id,at_millis,xp,points,reason,source_id) VALUES ('z',1,1,1,'X','y')",
    );
    await importData(b.db, await exportData(a.db, 1));
    expect(b.raw.prepare("SELECT COUNT(*) AS c FROM award").get().c).toBe(2);
  });
});

describe("rejection", () => {
  const mk = (tables: object, formatVersion = EXPORT_FORMAT_VERSION) =>
    JSON.stringify({ app: "stillquest", formatVersion, tables });

  async function rejects(text: string, message: RegExp) {
    const b = fresh();
    await b.db.run("INSERT INTO setting VALUES ('keep','1')");
    await expect(importData(b.db, text)).rejects.toThrow(message);
    expect(dump(b.raw).setting).toEqual([{ key: "keep", value: "1" }]);
  }

  it("rejects non-JSON and foreign files", async () => {
    await rejects("not json", /not a Stillquest export/i);
    await rejects(JSON.stringify({ hello: 1 }), /not a Stillquest export/i);
  });

  it("rejects a newer format version", async () => {
    await rejects(mk({}, EXPORT_FORMAT_VERSION + 1), /newer/i);
  });

  it("rejects unknown tables and columns", async () => {
    await rejects(mk({ setting: [{ key: "a", value: "b" }], mystery: [] }), /unknown table/i);
    await rejects(mk({ setting: [{ key: "a", value: "b", extra: 1 }] }), /unknown column/i);
  });

  it("rolls back everything when a later row fails the database constraints", async () => {
    await rejects(
      mk({
        setting: [{ key: "a", value: "b" }],
        reward: [{ id: "r", name: "bad", cost: -1, archived: 0, created_at: 1 }],
      }),
      /./,
    );
  });
});

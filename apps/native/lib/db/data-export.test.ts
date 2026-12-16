// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import {
  EXPORT_FORMAT_VERSION,
  EXPORT_TABLES,
  exportData,
  importData,
  importWithBackup,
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
  await q("INSERT INTO site VALUES ('reddit.com',10,'g1')");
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
  await q("INSERT INTO focus_session VALUES (1,'FOCUS','manual',60000,60000,'COMPLETED','h1')");
  await q("INSERT INTO nudge VALUES (5,'com.x','OPENS','ACCEPTED',0)");
  await q(
    "INSERT INTO progress_event (type, source, source_id, at_millis) VALUES ('habit.done','habit:a','habit:a:2026-12-01',5)",
  );
  await q(
    "INSERT INTO reset_program VALUES ('rp1',7,'2026-12-01','g1','[\"com.x\"]',NULL,'walk','active',10,'[\"reddit.com\"]')",
  );
  await q("INSERT INTO reset_day VALUES ('rp1','2026-12-01','slipped')");
  await q("INSERT INTO reset_created VALUES ('rp1','block','com.x')");
  await q("INSERT INTO urge VALUES ('u1',5,'Boredom',3,'resisted','late','com.x',NULL)");
  await q("INSERT INTO urge_trigger VALUES ('Commute',5)");
  await q("INSERT INTO identity VALUES (1,'I am a runner',5,5)");
  await q(
    "INSERT INTO habit (id,name,identity_id,cue_kind,cue_value,starter,full_version,active_days,reward_note,archived_at,created_at,updated_at,area_id) VALUES ('h1','Run',1,'time','07:00','Put on shoes','Run 30 min','12345','Coffee',NULL,5,5,'body')",
  );
  await q("INSERT INTO area VALUES ('custom1','Novels',0,0,6,5,5,'I am someone who writes')");
  await q("UPDATE area SET hidden = 1, updated_at = 9 WHERE id = 'money'");
  await q("INSERT INTO habit_log VALUES ('h1','2026-12-01','starter',5)");
  await q("INSERT INTO measurement VALUES ('h1','words','daily','up',500,5,5)");
  await q("INSERT INTO measurement_entry VALUES ('h1','2026-12-01',420.5,5)");
  await q("INSERT INTO project VALUES ('p1','Moon Gate',500,3,'active','h1',NULL,5,5)");
  await q("INSERT INTO book VALUES ('b1','Dune',400,'finished','h1',9,5,9)");
  await q("INSERT INTO goal VALUES ('gl1','Run 5k','body','2027-01-01','active',NULL,5,5)");
  await q("INSERT INTO goal_milestone VALUES ('gm1','gl1','First 1k',0,6,5)");
  await q("INSERT INTO goal_habit VALUES ('gl1','h1')");
  await q("INSERT INTO life_wheel_rating VALUES ('2026-11','body',6,5)");
  await q("INSERT INTO monthly_review VALUES ('2026-11','Walk more',5,5)");
  await q("INSERT INTO yearly_focus VALUES ('2026','Steady',5)");
  await q("INSERT INTO mood_checkin VALUES ('mc1','2026-12-01',5,4,2,'slow start')");
  await q("INSERT INTO workout_entry VALUES ('h1','2026-12-01','run')");
  await q("INSERT INTO sleep_log VALUES ('2026-12-01','23:30','07:00',4,450,5)");
  await q("INSERT INTO reach_out_name VALUES ('r1','Ann',5)");
  await q("INSERT INTO block_gate VALUES ('com.x','h1')");
  await q("INSERT INTO weekly_review VALUES ('2026-11-30','Start smaller',6,6)");
  await q("INSERT INTO weekly_review_choice VALUES ('2026-11-30','h1','shrink')");
  await q("INSERT INTO habit_reminder VALUES ('h1',1,7)");
  await q(
    "INSERT INTO journal_entry VALUES ('2026-12-01','Ran','Early start','Sleep sooner','Private words','communication',5,6)",
  );
  await q("INSERT INTO habit_prompt_set VALUES ('h1','communication')");
  await q(
    "INSERT INTO journal_reflection VALUES ('jr1','2026-12-01','communication','people','h1','Asked','Fine','Ask earlier',5)",
  );
}

const WITH_JOURNAL = { includeJournal: true };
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
    const file = JSON.parse(await exportData(a.db, 123, WITH_JOURNAL));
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
    const text = await exportData(a.db, 99, WITH_JOURNAL);
    const b = fresh();
    await importData(b.db, text);
    expect(dump(b.raw)).toEqual(before);
    // Re-exporting the imported database gives the same tables.
    expect(JSON.parse(await exportData(b.db, 99, WITH_JOURNAL)).tables).toEqual(
      JSON.parse(text).tables,
    );
  });

  it("round-trips the Areas slice: hidden Area, custom Area and a Habit's Area", async () => {
    const a = fresh();
    await seed(a.db);
    const b = fresh();
    await importData(b.db, await exportData(a.db, 1, WITH_JOURNAL));
    const areas = (await b.db.all(
      "SELECT id, name, hidden FROM area ORDER BY position, id",
    )) as any[];
    expect(areas.find((r) => r.id === "money").hidden).toBe(1);
    expect(areas.find((r) => r.id === "custom1")).toMatchObject({
      name: "Novels",
      hidden: 0,
    });
    expect(await b.db.all("SELECT area_id FROM habit WHERE id = 'h1'")).toEqual([
      { area_id: "body" },
    ]);
  });

  it("round-trips the Measurements slice: a Habit's Measurement and its entries", async () => {
    const a = fresh();
    await seed(a.db);
    const b = fresh();
    await importData(b.db, await exportData(a.db, 1, WITH_JOURNAL));
    expect(await b.db.all("SELECT unit, cadence, direction, target FROM measurement")).toEqual([
      { unit: "words", cadence: "daily", direction: "up", target: 500 },
    ]);
    expect(await b.db.all("SELECT day, value FROM measurement_entry")).toEqual([
      { day: "2026-12-01", value: 420.5 },
    ]);
  });

  it("round-trips the Journal slice when it is included", async () => {
    const a = fresh();
    await seed(a.db);
    const b = fresh();
    await importData(b.db, await exportData(a.db, 1, WITH_JOURNAL));
    expect(await b.db.all("SELECT day, went_well, body, tag FROM journal_entry")).toEqual([
      { day: "2026-12-01", went_well: "Ran", body: "Private words", tag: "communication" },
    ]);
  });

  it("round-trips prompt sets and reflections; reflections follow the journal opt-in", async () => {
    const a = fresh();
    await seed(a.db);
    const b = fresh();
    await importData(b.db, await exportData(a.db, 1, WITH_JOURNAL));
    expect(await b.db.all("SELECT * FROM habit_prompt_set")).toEqual([
      { habit_id: "h1", set_id: "communication" },
    ]);
    expect(await b.db.all("SELECT set_id, area_id, a3 FROM journal_reflection")).toEqual([
      { set_id: "communication", area_id: "people", a3: "Ask earlier" },
    ]);
    const off = JSON.parse(await exportData(a.db, 1));
    expect(off.tables.journal_reflection).toBeUndefined();
    expect(off.tables.habit_prompt_set).toHaveLength(1);
  });

  it("leaves the journal out unless switched on", async () => {
    const a = fresh();
    await seed(a.db);
    const text = await exportData(a.db, 1);
    expect(text).not.toContain("Private words");
    expect(JSON.parse(text).tables.journal_entry).toBeUndefined();
    // Switching it on in settings includes it with no explicit option.
    await a.db.run("INSERT INTO setting VALUES ('export_include_journal','1')");
    expect(await exportData(a.db, 1)).toContain("Private words");
  });

  it("never exports the lock or the include-journal setting, and ignores them on import", async () => {
    const a = fresh();
    await seed(a.db);
    await a.db.run("INSERT INTO setting VALUES ('journal_lock','1')");
    await a.db.run("INSERT INTO setting VALUES ('export_include_journal','1')");
    const text = await exportData(a.db, 1, WITH_JOURNAL);
    const keys = JSON.parse(text).tables.setting.map((r: any) => r.key);
    expect(keys).not.toContain("journal_lock");
    expect(keys).not.toContain("export_include_journal");
    // A hand-edited file cannot switch the lock on.
    const file = JSON.parse(text);
    file.tables.setting.push({ key: "journal_lock", value: "1" });
    const b = fresh();
    await importData(b.db, JSON.stringify(file));
    expect(await b.db.all("SELECT * FROM setting WHERE key = 'journal_lock'")).toEqual([]);
  });

  it("keeps the journal in the automatic backup taken before an import", async () => {
    const a = fresh();
    await seed(a.db);
    let backup = "";
    await importWithBackup(a.db, await exportData(a.db, 1), {
      confirm: async () => true,
      saveBackup: async (t) => void (backup = t),
    });
    expect(backup).toContain("Private words");
  });

  it("is idempotent when imported twice", async () => {
    const a = fresh();
    await seed(a.db);
    const text = await exportData(a.db, 1, WITH_JOURNAL);
    const b = fresh();
    await importData(b.db, text);
    await importData(b.db, text);
    expect(dump(b.raw)).toEqual(dump(a.raw));
  });

  it("merges by updated_at: newer wins, older does not overwrite", async () => {
    const a = fresh();
    await seed(a.db);
    const text = await exportData(a.db, 1, WITH_JOURNAL);
    const b = fresh();
    await b.db.run("INSERT INTO app_group VALUES ('g1','Newer',20)");
    await importData(b.db, text);
    expect(b.raw.prepare("SELECT name FROM app_group").get().name).toBe("Newer");
    await a.db.run("UPDATE app_group SET name='Newest', updated_at=30");
    await importData(b.db, await exportData(a.db, 2, WITH_JOURNAL));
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
    await importData(b.db, await exportData(a.db, 1, WITH_JOURNAL));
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

describe("safe import", () => {
  const file = JSON.stringify({
    app: "stillquest",
    formatVersion: EXPORT_FORMAT_VERSION,
    tables: { setting: [{ key: "new", value: "1" }] },
  });

  it("export carries a version", async () => {
    const a = fresh();
    expect(JSON.parse(await exportData(a.db)).formatVersion).toBe(EXPORT_FORMAT_VERSION);
  });

  it("confirms, saves a restorable backup of current data, then imports", async () => {
    const b = fresh();
    await b.db.run("INSERT INTO setting VALUES ('old','1')");
    const order: string[] = [];
    let backup = "";
    const res = await importWithBackup(b.db, file, {
      confirm: async () => (order.push("confirm"), true),
      saveBackup: async (t) => (order.push("backup"), void (backup = t)),
    });
    expect(res).toBe("imported");
    expect(order).toEqual(["confirm", "backup"]);
    expect(
      dump(b.raw)
        .setting.map((r: any) => r.key)
        .sort(),
    ).toEqual(["new", "old"]);
    const c = fresh();
    await importData(c.db, backup);
    expect(dump(c.raw).setting).toEqual([{ key: "old", value: "1" }]);
  });

  it("does nothing when the owner declines", async () => {
    const b = fresh();
    let saved = false;
    const res = await importWithBackup(b.db, file, {
      confirm: async () => false,
      saveBackup: async () => void (saved = true),
    });
    expect(res).toBe("cancelled");
    expect(saved).toBe(false);
    expect(dump(b.raw).setting).toEqual([]);
  });

  it("refuses a newer version before asking or backing up", async () => {
    const b = fresh();
    const calls: string[] = [];
    const newer = JSON.stringify({
      app: "stillquest",
      formatVersion: EXPORT_FORMAT_VERSION + 1,
      tables: {},
    });
    await expect(
      importWithBackup(b.db, newer, {
        confirm: async () => (calls.push("c"), true),
        saveBackup: async () => void calls.push("b"),
      }),
    ).rejects.toThrow(/newer version of Stillquest/);
    expect(calls).toEqual([]);
  });

  it("does not import when the backup cannot be saved", async () => {
    const b = fresh();
    await expect(
      importWithBackup(b.db, file, {
        confirm: async () => true,
        saveBackup: async () => {
          throw new Error("disk full");
        },
      }),
    ).rejects.toThrow(/disk full/);
    expect(dump(b.raw).setting).toEqual([]);
  });

  it("still imports an older-format file", async () => {
    const b = fresh();
    const old = JSON.stringify({
      app: "stillquest",
      formatVersion: 1,
      tables: { setting: [{ key: "k", value: "v" }] },
    });
    await importWithBackup(b.db, old, {
      confirm: async () => true,
      saveBackup: async () => {},
    });
    expect(dump(b.raw).setting).toEqual([{ key: "k", value: "v" }]);
  });
});

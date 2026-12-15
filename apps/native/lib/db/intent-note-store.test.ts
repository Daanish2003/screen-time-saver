// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import type { BlockEventRow } from "../wire";
import { insertBlockEventWithNote } from "./intent-note-store";
import type { SqlWriter } from "./sql-writer";
import { MIGRATIONS } from "./migrations";

function setup() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlWriter = { run: async (sql, ...p) => void raw.prepare(sql).run(...p) };
  return { raw, db };
}

const event: BlockEventRow = {
  atMillis: 5,
  pkg: "com.x",
  outcome: "CONTINUED",
  reason: "Bored",
  note: "check the score",
};

describe("insertBlockEventWithNote", () => {
  it("stores the Block event and its note locally, once", async () => {
    const { raw, db } = setup();
    await insertBlockEventWithNote(db, event, () => "n1", 99);
    await insertBlockEventWithNote(db, event, () => "n2", 99); // re-drain is idempotent
    expect(raw.prepare("SELECT COUNT(*) AS c FROM block_event").get().c).toBe(1);
    const rows = raw.prepare("SELECT * FROM intent_note").all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: "n1",
      at_millis: 5,
      pkg: "com.x",
      note: "check the score",
      updated_at: 99,
    });
  });

  it("stores no note row when the note was skipped", async () => {
    const { raw, db } = setup();
    await insertBlockEventWithNote(db, { ...event, note: null }, () => "n1", 99);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM block_event").get().c).toBe(1);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM intent_note").get().c).toBe(0);
  });
});

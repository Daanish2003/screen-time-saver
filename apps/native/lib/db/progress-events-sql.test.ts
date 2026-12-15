// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { rowToAward, type AwardRow } from "../awards";
import {
  goBackEvent,
  loadProgressEvents,
  recordEvent,
  sessionFinishedEvent,
  type ProgressEvent,
} from "../progress-events";
import { MIGRATIONS } from "./migrations";
import type { SqlWriter } from "./sql-writer";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS) raw.exec(m);
  const db = {
    run: async (sql: string, ...p: (string | number | null)[]) => void raw.prepare(sql).run(...p),
    all: async (sql: string, ...p: (string | number | null)[]) => raw.prepare(sql).all(...p),
  };
  return { raw, db: db as SqlWriter & typeof db };
}

const habit: ProgressEvent = {
  type: "habit.done",
  source: "habit:a",
  sourceId: "habit:a:2026-12-01",
  atMillis: 1000,
};

describe("recordEvent", () => {
  it("stores the event and its Award through one entry point", async () => {
    const { raw, db } = fresh();
    await recordEvent(db, habit);
    expect(await loadProgressEvents(db)).toEqual([habit]);
    const awards = raw
      .prepare("SELECT * FROM award")
      .all()
      .map((r: AwardRow) => rowToAward(r));
    expect(awards).toHaveLength(1);
    expect(awards[0]).toMatchObject({ reason: "HABIT_DONE", xp: 10, points: 5, atMillis: 1000 });
  });

  it("is idempotent: the same event twice changes nothing", async () => {
    const { raw, db } = fresh();
    await recordEvent(db, habit);
    await recordEvent(db, habit);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM progress_event").get().c).toBe(1);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM award").get().c).toBe(1);
  });

  it("records Blocker events without any Award", async () => {
    const { raw, db } = fresh();
    await recordEvent(db, {
      type: "block.goback",
      source: "blocker",
      sourceId: "5:com.x",
      atMillis: 5,
    });
    expect(raw.prepare("SELECT COUNT(*) AS c FROM progress_event").get().c).toBe(1);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM award").get().c).toBe(0);
  });

  it("records go-back and finished-session events once each, with no Award", async () => {
    const { raw, db } = fresh();
    const back = goBackEvent({ atMillis: 5, pkg: "com.x" });
    const done = sessionFinishedEvent({ startMillis: 100, actualMillis: 60_000 });
    for (let i = 0; i < 2; i++) {
      await recordEvent(db, back);
      await recordEvent(db, done);
    }
    expect((await loadProgressEvents(db)).map((e) => e.type)).toEqual([
      "block.goback",
      "session.finished",
    ]);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM award").get().c).toBe(0);
  });
});

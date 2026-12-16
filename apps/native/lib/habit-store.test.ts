import type { SqlDb } from "./db/sql-writer";
// @vitest-environment node
// @ts-ignore node:sqlite types are not installed (test-only, runs under Node)
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { MIGRATIONS } from "./db/migrations";
import {
  archiveHabit,
  createHabit,
  getIdentity,
  habitDoneToday,
  loadHabitLogs,
  loadHabits,
  logHabit,
  nextDue,
  setIdentity,
  updateHabit,
} from "./habit-store";
import { MAX_ACTIVE_HABITS } from "./habits";
import { loadProgressEvents } from "./progress-events";

function fresh() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  for (const m of MIGRATIONS) raw.exec(m);
  const db: SqlDb = {
    run: async (sql, ...p) => void raw.prepare(sql).run(...p),
    all: async (sql, ...p) => raw.prepare(sql).all(...p),
  };
  return { raw, db };
}

const at = (day: string, h = 9) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, h).getTime();
};
const input = {
  name: "Run",
  starter: "Put on shoes",
  full: "Run 30 min",
  activeDays: "1234567",
  cue: { kind: "time", time: "07:00" } as const,
  reward: "Good coffee",
};
let n = 0;
const id = () => `id${++n}`;

describe("Identity", () => {
  it("is a single row that can be rewritten", async () => {
    const { db } = fresh();
    expect(await getIdentity(db)).toBeNull();
    await setIdentity(db, "I am someone who moves daily", 1);
    await setIdentity(db, "I am a runner", 2);
    expect(await getIdentity(db)).toMatchObject({ text: "I am a runner", createdAt: 1 });
  });
});

describe("Habit CRUD", () => {
  it("creates, edits and archives a Habit", async () => {
    const { db } = fresh();
    await setIdentity(db, "I am a runner", 1);
    const made = await createHabit(db, input, 10, id);
    expect(made.ok).toBe(true);
    const hid = (made as { ok: true; id: string }).id;
    expect((await loadHabits(db))[0]).toMatchObject({
      id: hid,
      name: "Run",
      cue: { kind: "time", time: "07:00" },
      starter: "Put on shoes",
      reward: "Good coffee",
      archivedAt: null,
    });
    expect(
      (
        await updateHabit(
          db,
          hid,
          { ...input, name: "Run far", cue: { kind: "place", place: "Park" } },
          20,
        )
      ).ok,
    ).toBe(true);
    expect((await loadHabits(db))[0]).toMatchObject({
      name: "Run far",
      cue: { kind: "place", place: "Park" },
    });
    await archiveHabit(db, hid, 30);
    expect((await loadHabits(db))[0].archivedAt).toBe(30);
  });

  it("refuses to create a Habit without an Identity or past the cap", async () => {
    const { db } = fresh();
    expect((await createHabit(db, input, 1, id)).ok).toBe(false);
    await setIdentity(db, "I am a runner", 1);
    for (let i = 0; i < MAX_ACTIVE_HABITS; i++) {
      expect((await createHabit(db, input, 1, id)).ok).toBe(true);
    }
    const over = await createHabit(db, input, 1, id);
    expect(over).toMatchObject({ ok: false });
  });

  it("enforces the 3-Habit stack cap through the store", async () => {
    const { db } = fresh();
    await setIdentity(db, "x", 1);
    const a = (await createHabit(db, input, 1, id)) as { id: string };
    const b = (await createHabit(
      db,
      { ...input, cue: { kind: "after", habitId: a.id } },
      1,
      id,
    )) as { id: string };
    const c = (await createHabit(
      db,
      { ...input, cue: { kind: "after", habitId: b.id } },
      1,
      id,
    )) as { id: string };
    const d = await createHabit(db, { ...input, cue: { kind: "after", habitId: c.id } }, 1, id);
    expect(d.ok).toBe(false);
  });
});

describe("logHabit", () => {
  it("logs once per day, emits habit.done and answers 'done today'", async () => {
    const { db } = fresh();
    await setIdentity(db, "x", 1);
    const h = (await createHabit(db, input, 1, id)) as { id: string };
    const now = at("2026-12-15");
    expect(await habitDoneToday(db, h.id, now)).toBe(false);
    await logHabit(db, h.id, "starter", now);
    expect(await habitDoneToday(db, h.id, now)).toBe(true);
    expect(await habitDoneToday(db, h.id, at("2026-12-16"))).toBe(false);
    expect(await loadHabitLogs(db)).toEqual([
      { habitId: h.id, day: "2026-12-15", level: "starter", loggedAt: now },
    ]);
    const events = await loadProgressEvents(db);
    expect(events).toEqual([
      {
        type: "habit.done",
        source: `habit:${h.id}`,
        sourceId: `habit:${h.id}:2026-12-15`,
        level: "starter",
        area: "mind",
        atMillis: now,
      },
    ]);
  });

  it("upgrading Starter to full the same day keeps one log and one Award", async () => {
    const { db, raw } = fresh();
    await setIdentity(db, "x", 1);
    const h = (await createHabit(db, input, 1, id)) as { id: string };
    const now = at("2026-12-15");
    await logHabit(db, h.id, "starter", now);
    await logHabit(db, h.id, "full", now + 1000);
    await logHabit(db, h.id, "starter", now + 2000); // never downgrades
    expect((await loadHabitLogs(db)).map((l) => l.level)).toEqual(["full"]);
    expect(raw.prepare("SELECT COUNT(*) AS c FROM award").get().c).toBe(1);
  });

  it("rejects logging an archived or unknown Habit", async () => {
    const { db } = fresh();
    await setIdentity(db, "x", 1);
    const h = (await createHabit(db, input, 1, id)) as { id: string };
    await archiveHabit(db, h.id, 2);
    await expect(logHabit(db, h.id, "full", 3)).rejects.toThrow();
    await expect(logHabit(db, "nope", "full", 3)).rejects.toThrow();
  });
});

describe("nextDue", () => {
  it("finds the next due Habit for today, skipping done ones", async () => {
    const { db } = fresh();
    await setIdentity(db, "x", 1);
    const a = (await createHabit(db, input, 1, id)) as { id: string };
    const b = (await createHabit(
      db,
      { ...input, name: "Stretch", starter: "Touch toes", cue: { kind: "after", habitId: a.id } },
      1,
      id,
    )) as { id: string };
    const now = at("2026-12-15");
    expect((await nextDue(db, now))?.id).toBe(a.id);
    await logHabit(db, a.id, "full", now);
    const next = await nextDue(db, now);
    expect(next).toMatchObject({ id: b.id, starter: "Touch toes" });
    await logHabit(db, b.id, "starter", now);
    expect(await nextDue(db, now)).toBeNull();
  });
});

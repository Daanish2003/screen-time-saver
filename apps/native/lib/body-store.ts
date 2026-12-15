/**
 * Body persistence (SPEC-v4 sections 9 and 10): creating Habits from Body templates, the owner's
 * adult flag and height (kept in the settings table, so export and import carry them), and the
 * optional target weight with its BMI floor.
 */
import { BODY_TEMPLATES } from "./body-templates";
import type { SqlDb } from "./db/sql-writer";
import { createHabit, type SaveResult } from "./habit-store";
import { loadMeasurements, setMeasurement, type MeasurementResult } from "./measurement-store";
import { checkWeightTarget, type WeightUnit } from "./weight";

export interface BodyProfile {
  adult: boolean;
  heightCm: number | null;
}

const ADULT_KEY = "body.adult";
const HEIGHT_KEY = "body.height_cm";

async function putSetting(db: SqlDb, key: string, value: string | null) {
  if (value === null) return db.run("DELETE FROM setting WHERE key = ?", key);
  await db.run(
    "INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value,
  );
}

export async function loadBodyProfile(db: SqlDb): Promise<BodyProfile> {
  const rows = (await db.all(
    "SELECT key, value FROM setting WHERE key IN (?, ?)",
    ADULT_KEY,
    HEIGHT_KEY,
  )) as {
    key: string;
    value: string;
  }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const h = Number(get(HEIGHT_KEY));
  return { adult: get(ADULT_KEY) === "1", heightCm: Number.isFinite(h) && h > 0 ? h : null };
}

export async function saveBodyProfile(db: SqlDb, p: BodyProfile): Promise<void> {
  await putSetting(db, ADULT_KEY, p.adult ? "1" : "0");
  await putSetting(db, HEIGHT_KEY, p.heightCm ? String(p.heightCm) : null);
}

/** Creates a Habit in Body from a template; a weight template takes the owner's [unit]. */
export async function addBodyHabit(
  db: SqlDb,
  templateId: string,
  now: number,
  unit: WeightUnit,
): Promise<SaveResult | { ok: false; error: string }> {
  const t = BODY_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return { ok: false, error: "Unknown template." };
  const r = await createHabit(
    db,
    {
      name: t.name,
      starter: t.starter,
      full: t.full,
      activeDays: t.activeDays,
      cue: { kind: "none" },
      areaId: "body",
    },
    now,
  );
  if (r.ok && t.measurement) {
    await setMeasurement(
      db,
      r.id,
      { ...t.measurement, unit: t.kind === "weigh-in" ? unit : t.measurement.unit },
      now,
    );
  }
  return r;
}

/** Sets the weigh-in Habit's target (adults only, never below BMI 18.5); direction becomes down. */
export async function setWeightTarget(
  db: SqlDb,
  habitId: string,
  target: number,
  now: number,
): Promise<MeasurementResult> {
  const m = (await loadMeasurements(db)).find((x) => x.habitId === habitId);
  if (!m) return { ok: false, error: "This Habit has no number." };
  const error = checkWeightTarget(target, m.unit === "lb" ? "lb" : "kg", await loadBodyProfile(db));
  if (error) return { ok: false, error };
  return setMeasurement(db, habitId, { ...m, direction: "down", target }, now);
}

/** Clears the target without touching the rest of the number. */
export async function clearWeightTarget(db: SqlDb, habitId: string, now: number) {
  const m = (await loadMeasurements(db)).find((x) => x.habitId === habitId);
  if (m) await setMeasurement(db, habitId, { ...m, direction: "maintain", target: null }, now);
}

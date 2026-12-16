/** Area persistence: load, hide, add custom Areas and move Habits. Runs on any SqlDb. */
import { MAX_CUSTOM_AREAS, validateAreaName, type Area } from "./areas";
import type { SqlDb } from "./db/sql-writer";
import { newId as defaultId } from "./uuid";

export type AreaResult = { ok: true } | { ok: false; error: string };

export async function loadAreas(db: SqlDb): Promise<Area[]> {
  const rows = (await db.all("SELECT * FROM area ORDER BY position, id")) as {
    id: string;
    name: string;
    builtin: number;
    hidden: number;
    position: number;
    identity_line: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    builtin: r.builtin === 1,
    hidden: r.hidden === 1,
    position: r.position,
    identityLine: r.identity_line ?? null,
  }));
}

export async function setAreaHidden(
  db: SqlDb,
  id: string,
  hidden: boolean,
  now: number,
): Promise<void> {
  await db.run("UPDATE area SET hidden = ?, updated_at = ? WHERE id = ?", hidden ? 1 : 0, now, id);
}

/** Adds an Area of the owner's own (at most two), placed after the existing ones. */
export async function addCustomArea(
  db: SqlDb,
  name: string,
  now: number,
  newId: () => string = defaultId,
): Promise<AreaResult> {
  const areas = await loadAreas(db);
  if (areas.filter((a) => !a.builtin).length >= MAX_CUSTOM_AREAS) {
    return { ok: false, error: `You can add up to ${MAX_CUSTOM_AREAS} Areas of your own.` };
  }
  const error = validateAreaName(name, areas);
  if (error) return { ok: false, error };
  const position = Math.max(-1, ...areas.map((a) => a.position)) + 1;
  await db.run(
    "INSERT INTO area (id, name, builtin, hidden, position, created_at, updated_at) VALUES (?, ?, 0, 0, ?, ?, ?)",
    newId(),
    name.trim(),
    position,
    now,
    now,
  );
  return { ok: true };
}

/** Moves a Habit to another Area. */
export async function moveHabit(
  db: SqlDb,
  habitId: string,
  areaId: string,
  now: number,
): Promise<AreaResult> {
  if (!(await loadAreas(db)).some((a) => a.id === areaId)) {
    return { ok: false, error: "That Area no longer exists." };
  }
  await db.run("UPDATE habit SET area_id = ?, updated_at = ? WHERE id = ?", areaId, now, habitId);
  return { ok: true };
}

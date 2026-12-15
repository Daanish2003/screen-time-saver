/** Upsert of the weekly boss snapshot: the first row for a week keeps its id and defeat time. */
export const UPSERT_BOSS_SQL = `INSERT INTO boss_progress
  (id, week, boss_id, progress, target, defeated_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(week) DO UPDATE SET
    progress = excluded.progress,
    target = excluded.target,
    defeated_at = COALESCE(boss_progress.defeated_at, excluded.defeated_at),
    updated_at = excluded.updated_at`;

import type { BlockEventRow } from "../wire";

/** The slice of a SQLite connection the Block event insert needs (adapted from expo-sqlite in ./index). */
export interface IntentNoteDb {
  run(sql: string, ...params: (string | number | null)[]): Promise<void>;
}

/**
 * Inserts a Block event and, when the owner typed one, its intent note. Idempotent (a crash before the
 * native queue is trimmed re-drains). The note stays in this local table only.
 */
export async function insertBlockEventWithNote(
  db: IntentNoteDb,
  e: BlockEventRow,
  newId: () => string,
  nowMillis: number,
): Promise<void> {
  await db.run(
    "INSERT OR IGNORE INTO block_event (at_millis, pkg, outcome, reason) VALUES (?, ?, ?, ?)",
    e.atMillis,
    e.pkg,
    e.outcome,
    e.reason,
  );
  if (e.note) {
    await db.run(
      "INSERT OR IGNORE INTO intent_note (id, at_millis, pkg, note, updated_at) VALUES (?, ?, ?, ?, ?)",
      newId(),
      e.atMillis,
      e.pkg,
      e.note,
      nowMillis,
    );
  }
}

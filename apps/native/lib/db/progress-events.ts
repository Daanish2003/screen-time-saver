import { loadProgressEvents, recordEvent, type ProgressEvent } from "../progress-events";
import { getDb } from "./index";
import { sqlWriter } from "./sql-writer";

/** Records a progress event on the app database (the entry point features call). */
export async function recordProgressEvent(e: ProgressEvent): Promise<void> {
  await recordEvent(sqlWriter(await getDb()), e);
}

/** Every recorded progress event, oldest first. */
export async function allProgressEvents(): Promise<ProgressEvent[]> {
  const db = await getDb();
  return loadProgressEvents({
    ...sqlWriter(db),
    all: (sql, ...p) => db.getAllAsync(sql, ...p),
  });
}

import { loadProgressEvents, recordEvent, type ProgressEvent } from "../progress-events";
import { getDb } from "./index";
import { sqlDb } from "./sql-writer";

/** Records a progress event on the app database (the entry point features call). */
export async function recordProgressEvent(e: ProgressEvent): Promise<void> {
  await recordEvent(sqlDb(await getDb()), e);
}

/** Every recorded progress event, oldest first. */
export async function allProgressEvents(): Promise<ProgressEvent[]> {
  return loadProgressEvents(sqlDb(await getDb()));
}

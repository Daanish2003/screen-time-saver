/**
 * Focus Session helpers for the app. The rules (end time, no early end in Beast Mode, outcomes)
 * live in the native FocusSessions class so they work with the app closed; this file only parses
 * what native hands over and moves finished sessions into SQLite.
 */
export const FOCUS_PRESET_MINUTES = [15, 25, 45, 60] as const;

import {
  session as sessionCodec,
  sessionRecord,
  type Session,
  type SessionRecordRow,
} from "./wire";

export type { Session, SessionMode, SessionOutcome, SessionRecordRow } from "./wire";

/** Parses the native session line (versioned JSON, or the old "<MODE> <start> <planned>"). */
export function parseSession(line: string | null): Session | null {
  return line ? sessionCodec.parse(line) : null;
}

export function remainingMillis(session: Session, now: number): number {
  return Math.max(0, session.startMillis + session.plannedMillis - now);
}

/** m:ss, rounded up so the timer never reads 0:00 while time is left. */
export function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Parses a finished-session line (versioned JSON, or the old space-delimited one). */
export const parseSessionRecord = (line: string): SessionRecordRow | null =>
  sessionRecord.parse(line);

export interface SessionRecordSource {
  getSessionRecords(): string[];
  removeSessionRecords(count: number): void;
}

export interface SessionRecordSink {
  insert(record: SessionRecordRow): Promise<void>;
}

/** Moves finished sessions from the native queue into SQLite; returns how many were stored. */
export async function drainSessionRecords(
  source: SessionRecordSource,
  sink: SessionRecordSink,
): Promise<number> {
  const lines = source.getSessionRecords();
  let stored = 0;
  for (const line of lines) {
    const record = parseSessionRecord(line);
    if (!record) continue;
    await sink.insert(record);
    stored++;
  }
  // Inserts are idempotent (keyed by start time), so a crash before this line is safe.
  if (lines.length > 0) source.removeSessionRecords(lines.length);
  return stored;
}

/** The service being off only matters (and alerts) while a session is running. */
export function sessionNeedsAlert(session: Session | null, serviceEnabled: boolean): boolean {
  return session !== null && !serviceEnabled;
}

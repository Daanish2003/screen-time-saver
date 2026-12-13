/**
 * Focus Session helpers for the app. The rules (end time, no early end in Beast Mode, outcomes)
 * live in the native FocusSessions class so they work with the app closed; this file only parses
 * what native hands over and moves finished sessions into SQLite.
 */
export const FOCUS_PRESET_MINUTES = [15, 25, 45, 60] as const;

export type SessionMode = "FOCUS" | "BEAST";
export type SessionOutcome = "COMPLETED" | "ENDED_EARLY" | "EMERGENCY_EXIT";

export interface Session {
  mode: SessionMode;
  startMillis: number;
  plannedMillis: number;
}

export interface SessionRecordRow extends Session {
  actualMillis: number;
  outcome: SessionOutcome;
}

const MODES: readonly string[] = ["FOCUS", "BEAST"];
const OUTCOMES: readonly string[] = ["COMPLETED", "ENDED_EARLY", "EMERGENCY_EXIT"];

/** Parses "<MODE> <startMillis> <plannedMillis>" from the native module. */
export function parseSession(line: string | null): Session | null {
  if (!line) return null;
  const p = line.trim().split(" ");
  if (p.length !== 3 || !MODES.includes(p[0])) return null;
  const startMillis = Number(p[1]);
  const plannedMillis = Number(p[2]);
  if (!Number.isFinite(startMillis) || !Number.isFinite(plannedMillis)) return null;
  return { mode: p[0] as SessionMode, startMillis, plannedMillis };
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

/** Parses "<MODE> <start> <planned> <actual> <OUTCOME>" from the native outcome queue. */
export function parseSessionRecord(line: string): SessionRecordRow | null {
  const p = line.trim().split(" ");
  if (p.length !== 5 || !MODES.includes(p[0]) || !OUTCOMES.includes(p[4])) return null;
  const [startMillis, plannedMillis, actualMillis] = [Number(p[1]), Number(p[2]), Number(p[3])];
  if (![startMillis, plannedMillis, actualMillis].every(Number.isFinite)) return null;
  return {
    mode: p[0] as SessionMode,
    startMillis,
    plannedMillis,
    actualMillis,
    outcome: p[4] as SessionOutcome,
  };
}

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

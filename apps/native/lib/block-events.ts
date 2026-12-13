export type BlockOutcome = "WENT_BACK" | "CONTINUED";

export interface BlockEventRow {
  atMillis: number;
  pkg: string;
  outcome: BlockOutcome;
  reason: string | null;
}

const OUTCOMES: readonly string[] = ["WENT_BACK", "CONTINUED"];

/** Parses the native queue line "<epochMillis> <package> <OUTCOME> [reason]". */
export function parseBlockEvent(line: string): BlockEventRow | null {
  const parts = line.trim().split(" ");
  if (parts.length < 3) return null;
  const atMillis = Number(parts[0]);
  if (!Number.isInteger(atMillis) || !OUTCOMES.includes(parts[2])) return null;
  const reason = parts.slice(3).join(" ");
  return {
    atMillis,
    pkg: parts[1],
    outcome: parts[2] as BlockOutcome,
    reason: reason === "" ? null : reason,
  };
}

export interface EventSource {
  getBlockEvents(): string[];
  /** Removes the first [count] lines of the native queue. */
  removeBlockEvents(count: number): void;
}

export interface EventSink {
  insert(event: BlockEventRow): Promise<void>;
}

/** Moves Block events from the native queue into SQLite. Returns how many were stored. */
export async function drainBlockEvents(source: EventSource, sink: EventSink): Promise<number> {
  const lines = source.getBlockEvents();
  let stored = 0;
  for (const line of lines) {
    const event = parseBlockEvent(line);
    if (!event) continue;
    await sink.insert(event);
    stored++;
  }
  // Removed only after every insert succeeded; inserts are idempotent, so a crash here is safe.
  if (lines.length > 0) source.removeBlockEvents(lines.length);
  return stored;
}

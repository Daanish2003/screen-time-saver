import { event, type BlockEventRow } from "./wire";

export type { BlockEventRow, BlockOutcome } from "./wire";

/** Parses a native queue line (versioned JSON, or the old "<epochMillis> <package> <OUTCOME> [reason]"). */
export const parseBlockEvent = (line: string): BlockEventRow | null => event.parse(line);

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

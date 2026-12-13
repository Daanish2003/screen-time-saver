/** One native queue: lines of the wire format, oldest first, removed from the front once stored. */
export interface NativeQueue {
  read(): string[];
  /** Removes the first [count] lines of the native queue. */
  remove(count: number): void;
}

export interface DrainSpec<T> extends NativeQueue {
  /** A wire-format parser; lines it cannot read (null) are dropped along with the rest. */
  parse(line: string): T | null;
  /** Runs [fn] in one SQLite transaction: all of it commits, or none of it does. */
  transaction(fn: () => Promise<void>): Promise<void>;
  /** Stores one row. Must be idempotent (INSERT OR IGNORE, or an upsert): a crash before removal re-drains. */
  insert(row: T): Promise<void>;
}

/**
 * Moves everything in a native queue into SQLite: read the lines, parse them, insert every row in one
 * transaction, and only then remove exactly the lines it read (so lines queued meanwhile survive).
 * Returns the rows stored. If an insert fails nothing is stored and nothing is removed.
 */
export async function drainQueue<T>(spec: DrainSpec<T>): Promise<T[]> {
  const lines = spec.read();
  if (lines.length === 0) return [];
  const rows = lines.map(spec.parse).filter((r): r is T => r !== null);
  if (rows.length > 0) {
    await spec.transaction(async () => {
      for (const row of rows) await spec.insert(row);
    });
  }
  spec.remove(lines.length);
  return rows;
}

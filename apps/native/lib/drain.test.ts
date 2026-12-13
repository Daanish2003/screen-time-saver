import { describe, expect, it } from "vitest";

import { drainQueue } from "./drain";
import { event } from "./wire";

function harness(lines: string[], failOn?: number) {
  const calls: string[] = [];
  const spec = {
    read: () => lines,
    remove: (n: number) => void calls.push(`remove ${n}`),
    parse: event.parse,
    transaction: async (fn: () => Promise<void>) => {
      calls.push("begin");
      try {
        await fn();
        calls.push("commit");
      } catch (e) {
        calls.push("rollback");
        throw e;
      }
    },
    insert: async (e: { atMillis: number }) => {
      if (e.atMillis === failOn) throw new Error("disk");
      calls.push(`insert ${e.atMillis}`);
    },
  };
  return { spec, calls };
}

describe("drainQueue", () => {
  it("inserts every parsed row in one transaction, then removes exactly the lines it read", async () => {
    const { spec, calls } = harness([
      '{"v":1,"at":1,"pkg":"a","outcome":"WENT_BACK"}',
      "junk",
      "2 b CONTINUED Habit", // an old-format line queued before the upgrade
    ]);
    const rows = await drainQueue(spec);
    expect(rows.map((r) => r.atMillis)).toEqual([1, 2]);
    expect(calls).toEqual(["begin", "insert 1", "insert 2", "commit", "remove 3"]);
  });

  it("keeps the queue and rolls back when an insert fails", async () => {
    const { spec, calls } = harness(["1 a WENT_BACK", "2 b WENT_BACK"], 2);
    await expect(drainQueue(spec)).rejects.toThrow("disk");
    expect(calls).toEqual(["begin", "insert 1", "rollback"]);
  });

  it("does nothing for an empty queue", async () => {
    const { spec, calls } = harness([]);
    expect(await drainQueue(spec)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("still removes a queue that held only unreadable lines", async () => {
    const { spec, calls } = harness(["junk"]);
    expect(await drainQueue(spec)).toEqual([]);
    expect(calls).toEqual(["remove 1"]);
  });
});

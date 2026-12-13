import { describe, expect, it } from "vitest";

import {
  drainBlockEvents,
  parseBlockEvent,
  type EventSink,
  type EventSource,
} from "./block-events";

describe("parseBlockEvent", () => {
  it("parses a went-back line", () => {
    expect(parseBlockEvent("42000 com.android.chrome WENT_BACK")).toEqual({
      atMillis: 42000,
      pkg: "com.android.chrome",
      outcome: "WENT_BACK",
      reason: null,
    });
  });

  it("keeps a reason chip containing spaces", () => {
    expect(parseBlockEvent("7 com.x CONTINUED Look something up")?.reason).toBe(
      "Look something up",
    );
  });

  it("rejects garbage", () => {
    expect(parseBlockEvent("garbage")).toBeNull();
    expect(parseBlockEvent("1 pkg NOPE")).toBeNull();
  });
});

describe("drainBlockEvents", () => {
  it("stores every parsed event, then removes exactly the lines it read from the native queue", async () => {
    const calls: string[] = [];
    const source: EventSource = {
      getBlockEvents: () => ["1 a WENT_BACK", "junk", "2 b CONTINUED Habit"],
      removeBlockEvents: (n) => calls.push(`remove ${n}`),
    };
    const stored: unknown[] = [];
    const sink: EventSink = {
      insert: async (e) => {
        calls.push("insert");
        stored.push(e);
      },
    };
    const n = await drainBlockEvents(source, sink);
    expect(n).toBe(2);
    expect(calls).toEqual(["insert", "insert", "remove 3"]);
    expect(stored).toHaveLength(2);
  });

  it("keeps the native queue if storing fails", async () => {
    let removed = false;
    const source: EventSource = {
      getBlockEvents: () => ["1 a WENT_BACK"],
      removeBlockEvents: () => {
        removed = true;
      },
    };
    const sink: EventSink = {
      insert: async () => {
        throw new Error("disk");
      },
    };
    await expect(drainBlockEvents(source, sink)).rejects.toThrow("disk");
    expect(removed).toBe(false);
  });
});

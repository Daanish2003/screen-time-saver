import { describe, expect, it, vi } from "vitest";

import { settleWithin } from "./launch";

describe("settleWithin", () => {
  it("resolves when the work succeeds", async () => {
    await expect(settleWithin(Promise.resolve(1), 1000)).resolves.toBeUndefined();
  });

  it("resolves when the work fails, so a bad database never traps the splash", async () => {
    await expect(settleWithin(Promise.reject(new Error("x")), 1000)).resolves.toBeUndefined();
  });

  it("gives up after the time limit when the work hangs", async () => {
    vi.useFakeTimers();
    let done = false;
    const p = settleWithin(new Promise(() => {}), 3000).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(2999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(done).toBe(true);
    vi.useRealTimers();
  });
});

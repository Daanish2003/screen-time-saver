import { describe, expect, it, vi } from "vitest";

import { notifyDataChanged, onDataChanged } from "./data-events";

describe("data-events", () => {
  it("tells every subscriber when a log changes the data", () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = onDataChanged(a);
    const offB = onDataChanged(b);
    notifyDataChanged();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    offA();
    offB();
  });

  it("stops telling a subscriber once it unsubscribes", () => {
    const a = vi.fn();
    const off = onDataChanged(a);
    off();
    notifyDataChanged();
    expect(a).not.toHaveBeenCalled();
  });

  it("keeps notifying the others when one subscriber throws", () => {
    const bad = vi.fn(() => {
      throw new Error("boom");
    });
    const good = vi.fn();
    const offBad = onDataChanged(bad);
    const offGood = onDataChanged(good);
    notifyDataChanged();
    expect(good).toHaveBeenCalledTimes(1);
    offBad();
    offGood();
  });
});

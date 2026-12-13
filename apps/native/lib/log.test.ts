import { describe, expect, it } from "vitest";

import { reporter } from "./log";

describe("reporter", () => {
  it("reports the scope and error when enabled", () => {
    const seen: unknown[][] = [];
    reporter("drain", { enabled: () => true, sink: (...a) => seen.push(a) })(new Error("x"));
    expect(seen).toHaveLength(1);
    expect(seen[0][0]).toBe("[drain] failed");
  });
  it("stays silent when disabled and never throws", () => {
    const seen: unknown[][] = [];
    expect(() =>
      reporter("drain", { enabled: () => false, sink: (...a) => seen.push(a) })("boom"),
    ).not.toThrow();
    expect(seen).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import { parseBlockEvent } from "./block-events";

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

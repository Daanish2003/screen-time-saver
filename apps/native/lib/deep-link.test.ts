import { describe, expect, it } from "vitest";

import { acceptDeepLinkParams } from "./deep-link";

describe("acceptDeepLinkParams", () => {
  it("passes block/mode through in dev builds", () => {
    expect(acceptDeepLinkParams({ block: "a,b", mode: "FOCUS" }, true)).toEqual({
      block: "a,b",
      mode: "FOCUS",
    });
  });

  it("ignores everything in release builds", () => {
    expect(acceptDeepLinkParams({ block: "a,b", mode: "BEAST" }, false)).toEqual({});
  });

  it("drops unknown modes", () => {
    expect(acceptDeepLinkParams({ mode: "OFF" }, true)).toEqual({});
  });
});

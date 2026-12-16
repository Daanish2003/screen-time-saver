import { describe, expect, it } from "vitest";

import { needsBlockingSetup, shouldAskPermissions, showGameLayer } from "./first-run";

describe("first run", () => {
  it("shows the game layer only after the first XP", () => {
    expect(showGameLayer(0)).toBe(false);
    expect(showGameLayer(5)).toBe(true);
  });
  it("needs blocking setup until a Block exists", () => {
    expect(needsBlockingSetup(0)).toBe(true);
    expect(needsBlockingSetup(1)).toBe(false);
  });
  it("asks for permissions on the first Block only, and only when missing", () => {
    const none = { usage: false, overlay: false };
    expect(shouldAskPermissions(true, true, none)).toBe(true);
    expect(shouldAskPermissions(true, true, { usage: true, overlay: true })).toBe(false);
    expect(shouldAskPermissions(false, true, none)).toBe(false);
    expect(shouldAskPermissions(true, false, none)).toBe(false);
  });
});

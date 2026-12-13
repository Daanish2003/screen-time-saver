import { describe, expect, it } from "vitest";

import { newId } from "./uuid";

describe("newId", () => {
  it("has the UUID v4 shape without needing globalThis.crypto", () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
    try {
      expect(newId()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    } finally {
      if (saved) Object.defineProperty(globalThis, "crypto", saved);
    }
  });

  it("gives different ids", () => {
    expect(newId()).not.toBe(newId());
  });
});

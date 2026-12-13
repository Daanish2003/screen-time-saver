import { describe, expect, it } from "vitest";

import { APP_NAME } from "./app-name";

describe("test scaffold", () => {
  it("runs a trivial test through Vitest", () => {
    expect(APP_NAME).toBe("Screen Time Saver");
  });
});

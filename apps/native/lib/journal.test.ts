import { describe, expect, it } from "vitest";

import { isBlankEntry, normalizeEntry, validateEntry } from "./journal";

describe("Journal entry rules", () => {
  it("needs at least a prompt answer or free text", () => {
    expect(validateEntry({})).not.toBeNull();
    expect(validateEntry({ text: "   ", wentWell: "" })).not.toBeNull();
  });

  it("accepts a prompt answer alone, free text alone, or both", () => {
    expect(validateEntry({ wasHard: "Mornings" })).toBeNull();
    expect(validateEntry({ text: "Quiet day." })).toBeNull();
    expect(validateEntry({ wentWell: "Ran", text: "More" })).toBeNull();
  });

  it("trims and treats missing fields as empty", () => {
    expect(normalizeEntry({ wentWell: " Ran ", text: "x" })).toEqual({
      wentWell: "Ran",
      wasHard: "",
      willChange: "",
      text: "x",
    });
    expect(isBlankEntry(normalizeEntry({ text: " " }))).toBe(true);
  });
});

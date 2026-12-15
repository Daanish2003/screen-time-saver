import { describe, expect, it } from "vitest";

import { rankForLevel } from "./rank";

describe("rankForLevel", () => {
  it.each([
    [1, "E"],
    [3, "E"],
    [4, "D"],
    [9, "D"],
    [10, "C"],
    [19, "C"],
    [20, "B"],
    [34, "B"],
    [35, "A"],
    [49, "A"],
    [50, "S"],
    [120, "S"],
  ] as const)("level %i is rank %s", (level, rank) => {
    expect(rankForLevel(level)).toBe(rank);
  });
});

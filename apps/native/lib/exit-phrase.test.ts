import { describe, expect, it } from "vitest";

import { EXIT_PHRASE_WORDS, newExitPhrase } from "./exit-phrase";

describe("newExitPhrase", () => {
  it("gives a different phrase on each Beast Mode exit attempt", () => {
    const phrases = new Set(Array.from({ length: 20 }, () => newExitPhrase()));
    expect(phrases.size).toBeGreaterThan(15);
  });

  it("is several lowercase words", () => {
    expect(newExitPhrase()).toMatch(new RegExp(`^([a-z]+ ){${EXIT_PHRASE_WORDS - 1}}[a-z]+$`));
  });

  it("is repeatable from a seeded random source", () => {
    const seq = (seed: number) => {
      let s = seed;
      return () => (s = (s * 16807) % 2147483647) / 2147483647;
    };
    expect(newExitPhrase(seq(7))).toBe(newExitPhrase(seq(7)));
    expect(newExitPhrase(seq(7))).not.toBe(newExitPhrase(seq(8)));
  });

  it("never repeats the previous attempt's phrase, even with a stuck random source", () => {
    const stuck = () => 0;
    const first = newExitPhrase(stuck);
    expect(newExitPhrase(stuck, first)).not.toBe(first);
  });
});

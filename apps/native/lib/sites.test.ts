// @ts-ignore node:fs types are not installed (test-only, runs under Node)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { limitTargetError, normalizeSite } from "./sites";

describe("normalizeSite", () => {
  it("reduces a typed or pasted domain or URL to the bare domain", () => {
    expect(normalizeSite("reddit.com")).toBe("reddit.com");
    expect(normalizeSite("  Reddit.com ")).toBe("reddit.com");
    expect(normalizeSite("https://www.reddit.com/r/kotlin?x=1#y")).toBe("reddit.com");
    expect(normalizeSite("http://old.reddit.com:8080/")).toBe("old.reddit.com");
  });

  it("refuses anything that is not a domain", () => {
    for (const bad of ["", "localhost", "*.reddit.com", "red dit.com", "reddit..com", "1.2.3.4"]) {
      expect(normalizeSite(bad)).toBeNull();
    }
  });
});

describe("normalizeSite shared vectors", () => {
  const rows = readFileSync(
    new URL("../../../packages/wire-fixtures/sites-normalize.tsv", import.meta.url),
    "utf8",
  )
    .split("\n")
    .filter((l: string) => !l.startsWith("#") && l.includes("\t"));

  it("agrees with Sites.normalize in the rules engine", () => {
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) {
      const [input, expected] = row.split("\t");
      expect(normalizeSite(input), `input '${input}'`).toBe(expected === "NULL" ? null : expected);
    }
  });
});

describe("limitTargetError", () => {
  const sites = ["reddit.com"];

  it("refuses a Daily Limit or Open Limit on a Site", () => {
    expect(limitTargetError("reddit.com", sites)).toMatch(/Sites/);
  });

  it("allows a Limit on an app", () => {
    expect(limitTargetError("com.reddit.frontpage", sites)).toBeNull();
    expect(limitTargetError(null, sites)).toBeNull();
  });
});

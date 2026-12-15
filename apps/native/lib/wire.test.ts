// @ts-ignore node:fs types are not installed (test-only, runs under Node)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { codecs, event, normalize, schedule, WIRE_VERSION } from "./wire";

/** The golden lines shared with the Kotlin tests (WireTest.kt in the rules-engine). */
const fixtures = readFileSync(
  new URL("../../../packages/wire-fixtures/wire.tsv", import.meta.url),
  "utf8",
)
  .split("\n")
  .filter((l: string) => l.trim() !== "" && !l.startsWith("#"))
  .map((l: string) => l.split("\t") as [string, string, string]);

describe("wire format", () => {
  it("parses every golden line to its canonical line", () => {
    expect(fixtures.length).toBeGreaterThan(40);
    for (const [kind, input, canonical] of fixtures) {
      expect(normalize(kind, input), `${kind}: ${input}`).toBe(
        canonical === "-" ? null : canonical,
      );
    }
  });

  it("has fixtures for every kind", () => {
    expect(new Set(fixtures.map((f: string[]) => f[0]))).toEqual(new Set(Object.keys(codecs)));
  });

  it("writes only the current version", () => {
    const line = event.encode({ atMillis: 5, pkg: "com.x", outcome: "CONTINUED", reason: "Bored" });
    expect(line).toBe('{"v":1,"at":5,"pkg":"com.x","outcome":"CONTINUED","reason":"Bored"}');
    expect(JSON.parse(line).v).toBe(WIRE_VERSION);
  });

  it("carries an optional intent note and leaves it out when skipped", () => {
    const e = { atMillis: 5, pkg: "com.x", outcome: "CONTINUED" as const, reason: "Bored" };
    expect(event.encode({ ...e, note: null })).toBe(
      '{"v":1,"at":5,"pkg":"com.x","outcome":"CONTINUED","reason":"Bored"}',
    );
    const withNote = { ...e, note: "check the score" };
    expect(event.parse(event.encode(withNote))).toEqual(withNote);
  });

  it("round-trips control characters", () => {
    const e = { atMillis: 5, pkg: "com.x", outcome: "CONTINUED" as const, reason: 'a\nb\u0001"\\' };
    expect(event.parse(event.encode(e))).toEqual(e);
  });

  it("sorts days and packages when writing a Schedule", () => {
    const line = schedule.encode({
      id: "s",
      enabled: true,
      mode: "FOCUS",
      days: [3, 1],
      startMin: 1,
      endMin: 2,
      pkgs: ["b", "a"],
    });
    expect(line).toBe(
      '{"v":1,"id":"s","enabled":true,"mode":"FOCUS","days":[1,3],"start":1,"end":2,"pkgs":["a","b"]}',
    );
  });

  it("rejects trailing garbage", () => {
    expect(event.parse('{"v":1,"at":5,"pkg":"p","outcome":"WENT_BACK"} x')).toBeNull();
  });
});

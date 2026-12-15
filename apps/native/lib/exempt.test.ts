// @ts-ignore node:fs types are not installed (test-only, runs under Node)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  BUNDLED_EXEMPT,
  exemptReasonText,
  isValidPackageName,
  mergeExempt,
  parseDiscovered,
  pickerEntries,
} from "./exempt";
import { limitLines } from "./limits";
import { buildInsights } from "./insights";
import { MIN } from "./usage";

const shared = readFileSync(
  new URL("../../../packages/wire-fixtures/exempt-bundled.tsv", import.meta.url),
  "utf8",
)
  .split("\n")
  .filter((l: string) => l.trim() !== "" && !l.startsWith("#"))
  .map((l: string) => l.split("\t")[0]);

describe("bundled exempt list", () => {
  it("equals the shared fixture the Kotlin side checks (same packages, same order)", () => {
    expect(BUNDLED_EXEMPT).toEqual(shared);
    expect(new Set(shared).size).toBe(shared.length);
  });
});

describe("mergeExempt", () => {
  it("unions bundled, UPI-discovered, default dialer and SMS, and owner additions", () => {
    const m = mergeExempt({
      bundled: ["a.bank"],
      upi: ["b.upi", " "],
      dialer: "c.dialer",
      sms: null,
      owner: ["d.mine"],
    });
    expect(Object.fromEntries(m)).toEqual({
      "a.bank": "BUNDLED",
      "b.upi": "UPI",
      "c.dialer": "DIALER",
      "d.mine": "OWNER",
    });
  });

  it("keeps the first reason when several sources list the same app", () => {
    const m = mergeExempt({ bundled: ["x"], upi: ["x"], owner: ["x"] });
    expect(m.get("x")).toBe("BUNDLED");
  });

  it("defaults to the bundled list", () => {
    expect([...mergeExempt({}).keys()]).toEqual(BUNDLED_EXEMPT);
  });
});

describe("parseDiscovered", () => {
  it("reads the lines the service reports at runtime", () => {
    expect(
      parseDiscovered([
        "UPI\tb.upi",
        "DIALER\tc.dialer",
        "SMS\te.sms",
        "UPI\tf.upi",
        "junk",
        "NOPE\tx",
      ]),
    ).toEqual({ upi: ["b.upi", "f.upi"], dialer: "c.dialer", sms: "e.sms" });
  });
});

describe("Blocklist picker", () => {
  const exempt = mergeExempt({ bundled: ["a.bank"], owner: ["d.mine"] });
  const apps = [
    { pkg: "a.bank", label: "Bank" },
    { pkg: "d.mine", label: "Mine" },
    { pkg: "z.feed", label: "Feed" },
  ];

  it("shows exempt apps disabled with a reason, others enabled", () => {
    const rows = pickerEntries(apps, new Set(["z.feed"]), exempt);
    expect(rows).toEqual([
      {
        pkg: "a.bank",
        label: "Bank",
        blocked: false,
        disabled: true,
        reason: exemptReasonText("BUNDLED"),
      },
      {
        pkg: "d.mine",
        label: "Mine",
        blocked: false,
        disabled: true,
        reason: exemptReasonText("OWNER"),
      },
      { pkg: "z.feed", label: "Feed", blocked: true, disabled: false, reason: null },
    ]);
  });

  it("never shows an exempt app as blocked, even if it was on the Blocklist before", () => {
    const rows = pickerEntries(apps, new Set(["a.bank"]), exempt);
    expect(rows[0].blocked).toBe(false);
  });

  it("gives every reason a plain-words text", () => {
    for (const r of ["BUNDLED", "UPI", "DIALER", "SMS", "OWNER"] as const) {
      expect(exemptReasonText(r).length).toBeGreaterThan(10);
    }
  });
});

describe("owner additions", () => {
  it("accepts Android package names only", () => {
    expect(isValidPackageName("com.example.bank")).toBe(true);
    expect(isValidPackageName("in.org.npci.upiapp")).toBe(true);
    expect(isValidPackageName("nodots")).toBe(false);
    expect(isValidPackageName("com..x")).toBe(false);
    expect(isValidPackageName("com.x y")).toBe(false);
    expect(isValidPackageName("")).toBe(false);
  });
});

describe("Limits and Insights", () => {
  const limit = { id: "1", kind: "minutes" as const, value: 30, perOpen: null };

  it("drops exempt apps from Limit lines so their time never triggers a Limit", () => {
    const blocks = [
      { pkg: "a.bank", groupId: "g" },
      { pkg: "z.feed", groupId: "g" },
    ];
    const lines = limitLines([{ ...limit, pkg: null, groupId: "g" }], blocks, new Set(["a.bank"]));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("z.feed");
    expect(lines[0]).not.toContain("a.bank");
  });

  it("omits a Limit whose only target is exempt", () => {
    expect(
      limitLines([{ ...limit, pkg: "a.bank", groupId: null }], [], new Set(["a.bank"])),
    ).toEqual([]);
  });

  it("shows exempt time in Insights, flagged, without a Limit trigger", () => {
    const now = new Date(2026, 11, 13, 20).getTime();
    const r = buildInsights({
      now,
      usage: [
        { day: "2026-12-13", pkg: "a.bank", ms: 12 * MIN, opens: 2 },
        { day: "2026-12-13", pkg: "z.feed", ms: 30 * MIN, opens: 1 },
      ],
      events: [],
      gaps: [],
      exempt: new Map([["a.bank", "BUNDLED" as const]]),
    });
    expect(r.totalMs).toBe(42 * MIN);
    expect(r.exemptMs).toBe(12 * MIN);
    expect(r.apps.find((a) => a.pkg === "a.bank")?.exempt).toBe("BUNDLED");
    expect(r.apps.find((a) => a.pkg === "z.feed")?.exempt).toBeUndefined();
  });
});

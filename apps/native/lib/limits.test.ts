import { describe, expect, it } from "vitest";

import { describeLimit, limitLines, type LimitRow } from "./limits";

const blocklist = [
  { pkg: "com.a", groupId: "g1" },
  { pkg: "com.b", groupId: "g1" },
  { pkg: "com.c", groupId: null },
];
const row = (o: Partial<LimitRow>): LimitRow => ({
  id: "1",
  kind: "minutes",
  value: 30,
  perOpen: null,
  pkg: null,
  groupId: null,
  ...o,
});

describe("limitLines", () => {
  it("mirrors an app Limit as one line for the service", () => {
    expect(limitLines([row({ pkg: "com.c" })], blocklist)).toEqual([
      '{"v":1,"kind":"MINUTES","value":30,"pkgs":["com.c"]}',
    ]);
  });

  it("expands a Group Limit to its members, with minutes per open", () => {
    const l = row({ kind: "opens", value: 5, perOpen: 10, groupId: "g1" });
    expect(limitLines([l], blocklist)).toEqual([
      '{"v":1,"kind":"OPENS","value":5,"perOpen":10,"pkgs":["com.a","com.b"]}',
    ]);
  });

  it("drops a Group Limit whose Group has no members", () => {
    expect(limitLines([row({ groupId: "gone" })], blocklist)).toEqual([]);
  });
});

describe("describeLimit", () => {
  it("reads naturally", () => {
    expect(describeLimit(row({ pkg: "x" }))).toBe("30 min a day");
    expect(describeLimit(row({ kind: "opens", value: 5, pkg: "x" }))).toBe("5 opens a day");
    expect(describeLimit(row({ kind: "opens", value: 1, perOpen: 10, pkg: "x" }))).toBe(
      "1 open a day, 10 min each",
    );
  });
});

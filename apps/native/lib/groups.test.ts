import { describe, expect, it } from "vitest";

import { applyPreset, GROUP_PRESETS, groupMembers, presetMembers } from "./groups";
import { normalizeSite } from "./sites";

describe("presetMembers", () => {
  it("returns only the preset's apps that are installed", () => {
    const social = GROUP_PRESETS.find((p) => p.name === "Social")!;
    const installed = ["com.instagram.android", "com.example.notes", "com.reddit.frontpage"];
    expect(presetMembers(social, installed).sort()).toEqual([
      "com.instagram.android",
      "com.reddit.frontpage",
    ]);
  });
});

describe("applyPreset", () => {
  const state = {
    blocklist: [{ pkg: "com.a", groupId: null as string | null }],
    groups: [] as { id: string; name: string }[],
  };

  it("adds the Group, blocks its members, and leaves existing Blocks alone", () => {
    const out = applyPreset(state, { name: "Video", id: "g1" }, ["com.b", "com.c"]);
    expect(out.groups).toEqual([{ id: "g1", name: "Video" }]);
    expect(out.blocklist).toEqual([
      { pkg: "com.a", groupId: null },
      { pkg: "com.b", groupId: "g1" },
      { pkg: "com.c", groupId: "g1" },
    ]);
  });

  it("moves an already-blocked app into the Group (a Block is in at most one Group)", () => {
    const out = applyPreset(state, { name: "Video", id: "g1" }, ["com.a"]);
    expect(out.blocklist).toEqual([{ pkg: "com.a", groupId: "g1" }]);
  });

  it("does nothing when no member is installed", () => {
    expect(applyPreset(state, { name: "Video", id: "g1" }, [])).toEqual(state);
  });
});

describe("presets with Sites", () => {
  it("offers adult, social and news presets that carry valid Site domains", () => {
    for (const name of ["Adult", "Social", "News"]) {
      const p = GROUP_PRESETS.find((g) => g.name === name)!;
      expect(p.sites.length).toBeGreaterThan(0);
      for (const d of p.sites) expect(normalizeSite(d)).toBe(d);
    }
    expect(GROUP_PRESETS.find((g) => g.name === "Adult")!.packages).toEqual([]);
  });
});

describe("applyPreset with Sites", () => {
  const state = {
    blocklist: [] as { pkg: string; groupId: string | null }[],
    groups: [] as { id: string; name: string }[],
    sites: [
      { domain: "old.com", groupId: null as string | null },
      { domain: "x.com", groupId: null as string | null },
    ],
  };

  it("adds the Group with Sites even when no app is installed", () => {
    const out = applyPreset(state, { name: "Adult", id: "g1" }, [], ["a.com", "x.com"]);
    expect(out.groups).toEqual([{ id: "g1", name: "Adult" }]);
    expect(out.sites).toEqual([
      { domain: "old.com", groupId: null },
      { domain: "x.com", groupId: "g1" },
      { domain: "a.com", groupId: "g1" },
    ]);
  });

  it("mixes apps and Sites in one Group", () => {
    const out = applyPreset(state, { name: "Social", id: "g1" }, ["com.b"], ["a.com"]);
    expect(groupMembers(out, "g1")).toEqual(["com.b", "a.com"]);
  });

  it("does nothing with neither apps nor Sites", () => {
    expect(applyPreset(state, { name: "X", id: "g1" }, [], [])).toBe(state);
  });
});

import { describe, expect, it } from "vitest";

import { applyPreset, GROUP_PRESETS, presetMembers } from "./groups";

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

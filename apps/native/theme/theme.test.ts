import { describe, expect, it } from "vitest";

import { companionAnimation, COMPANION_LABELS, type CompanionState } from "./companion";
import { contrastRatio, paletteFor, palettes, resolveTheme } from "./colors";
import { durationFor } from "./motion";
import { spacing } from "./spacing";

describe("theme resolution", () => {
  it("follows the system scheme and defaults to light", () => {
    expect(resolveTheme("dark")).toBe("dark");
    expect(resolveTheme("light")).toBe("light");
    expect(resolveTheme(null)).toBe("light");
    expect(resolveTheme(undefined)).toBe("light");
    expect(paletteFor("dark")).toBe(palettes.dark);
  });
  it("defines the same tokens in both themes", () => {
    expect(Object.keys(palettes.dark).sort()).toEqual(Object.keys(palettes.light).sort());
  });
  it.each(["light", "dark"] as const)("keeps text legible in %s", (t) => {
    const p = palettes[t];
    expect(contrastRatio(p.text, p.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.text, p.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.textMuted, p.background)).toBeGreaterThanOrEqual(4.5);
    // The owner-chosen indigo #6366F1 with white is 4.47:1; large bold button labels need 3:1.
    expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.4);
    expect(contrastRatio(p.onDanger, p.danger)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.onSecondary, p.secondary)).toBeGreaterThanOrEqual(4.5);
  });
  it("uses a 4-point spacing grid", () => {
    for (const v of Object.values(spacing)) expect(v % 4).toBe(0);
  });
});

describe("motion", () => {
  it("collapses durations under reduced motion", () => {
    expect(durationFor(250, true)).toBe(0);
    expect(durationFor(250, false)).toBe(250);
  });
});

describe("companion", () => {
  const states: CompanionState[] = ["idle", "happy", "breathing", "celebrating"];
  it("animates every state normally", () => {
    for (const s of states) expect(companionAnimation(s, false).animated).toBe(true);
  });
  it("is completely still under reduced motion but keeps its face", () => {
    for (const s of states) {
      const a = companionAnimation(s, true);
      expect(a.animated).toBe(false);
      expect(a.scaleTo).toBe(1);
      expect(a.bounce).toBe(0);
      expect(a.face).toBe(companionAnimation(s, false).face);
    }
  });
  it("has a distinct accessibility label per state", () => {
    expect(new Set(states.map((s) => COMPANION_LABELS[s])).size).toBe(4);
  });
  it("breathing is the slowest and celebrating bounces most", () => {
    const c = (s: CompanionState) => companionAnimation(s, false);
    expect(c("breathing").cycleMs).toBeGreaterThan(c("idle").cycleMs);
    expect(c("celebrating").bounce).toBeGreaterThan(c("happy").bounce);
  });
});

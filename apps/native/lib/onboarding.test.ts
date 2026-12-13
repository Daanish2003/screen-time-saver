import { describe, expect, it } from "vitest";

import { nextStep, ONBOARDING_STEPS } from "./onboarding";

describe("onboarding", () => {
  it("asks for exactly three permissions: accessibility, notifications, usage access", () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual(["accessibility", "notifications", "usage"]);
  });

  it("discloses that the Accessibility Service only reads which app is in front", () => {
    const a = ONBOARDING_STEPS.find((s) => s.id === "accessibility")!;
    expect(a.disclosure).toMatch(/only reads which app is in front/i);
  });

  it("points at the first permission not yet granted, then at nothing", () => {
    expect(nextStep({ accessibility: false, notifications: false, usage: false })).toBe(
      "accessibility",
    );
    expect(nextStep({ accessibility: true, notifications: false, usage: false })).toBe(
      "notifications",
    );
    expect(nextStep({ accessibility: true, notifications: true, usage: false })).toBe("usage");
    expect(nextStep({ accessibility: true, notifications: true, usage: true })).toBeNull();
  });
});

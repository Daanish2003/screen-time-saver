import { describe, expect, it } from "vitest";

import { nextStep, ONBOARDING_STEPS } from "./onboarding";

describe("onboarding", () => {
  it("asks for exactly three permissions: usage access, overlay, notifications", () => {
    expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual(["usage", "overlay", "notifications"]);
  });

  it("never mentions the Accessibility Service", () => {
    for (const s of ONBOARDING_STEPS) expect(`${s.title} ${s.disclosure}`).not.toMatch(/accessib/i);
  });

  it("explains each permission in plain words before the system screen", () => {
    const text = (id: string) => ONBOARDING_STEPS.find((s) => s.id === id)!.disclosure;
    expect(text("usage")).toMatch(/which app is in front/i);
    expect(text("overlay")).toMatch(/block screen/i);
    expect(text("notifications")).toMatch(/blocking is on or off/i);
  });

  it("points at the first permission not yet granted, then at nothing", () => {
    expect(nextStep({ usage: false, overlay: false, notifications: false })).toBe("usage");
    expect(nextStep({ usage: true, overlay: false, notifications: false })).toBe("overlay");
    expect(nextStep({ usage: true, overlay: true, notifications: false })).toBe("notifications");
    expect(nextStep({ usage: true, overlay: true, notifications: true })).toBeNull();
  });
});

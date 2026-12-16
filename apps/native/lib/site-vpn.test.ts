import { describe, expect, it } from "vitest";

import { SITE_VPN_EXPLAINER, SITE_VPN_WARNINGS, siteVpnStep } from "./site-vpn";

describe("siteVpnStep", () => {
  it("asks for consent before the VPN can start", () => {
    expect(siteVpnStep(false, false)).toBe("consent");
  });
  it("offers to start once consent was given", () => {
    expect(siteVpnStep(true, false)).toBe("start");
  });
  it("shows on whenever the VPN is running", () => {
    expect(siteVpnStep(true, true)).toBe("on");
  });
});

describe("copy", () => {
  it("explains the key icon and the single-VPN limit", () => {
    expect(SITE_VPN_EXPLAINER.join(" ")).toMatch(/key icon/);
    expect(SITE_VPN_WARNINGS.join(" ")).toMatch(/Only one VPN/);
  });
});

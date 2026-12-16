import { describe, expect, it } from "vitest";

import { BEAST_VPN_PROMPT, offerAlwaysOnPrompt, privateDnsWarning, SITE_VPN_EXPLAINER, SITE_VPN_WARNINGS, siteVpnStep } from "./site-vpn";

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

describe("privateDnsWarning", () => {
  it("warns when Private DNS names a provider, which skips the filter", () => {
    expect(privateDnsWarning("hostname")).toMatch(/Private DNS/);
  });
  it("stays quiet for Automatic, Off or an unknown setting", () => {
    expect(privateDnsWarning("opportunistic")).toBeNull();
    expect(privateDnsWarning("off")).toBeNull();
    expect(privateDnsWarning(null)).toBeNull();
  });
});

describe("Beast Mode prompt", () => {
  it("is offered when Site blocking is turned on during a Beast session, not a Focus Session or none", () => {
    expect(offerAlwaysOnPrompt({ mode: "BEAST" })).toBe(true);
    expect(offerAlwaysOnPrompt({ mode: "FOCUS" })).toBe(false);
    expect(offerAlwaysOnPrompt(null)).toBe(false);
  });

  it("asks for always-on VPN and blocking connections without VPN", () => {
    expect(BEAST_VPN_PROMPT.body).toMatch(/Always-on VPN/);
    expect(BEAST_VPN_PROMPT.body).toMatch(/Block connections without VPN/);
  });
});

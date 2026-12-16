/** Copy and state for the Site blocking (local VPN) setup screen. Plain words, nothing is sent anywhere. */

export const SITE_VPN_EXPLAINER = [
  "Stillquest blocks websites with a VPN that runs only on this phone. No traffic leaves your phone for us, and we never see the pages you visit.",
  "It only looks at which website name an app asks for, then blocks the ones on your list. It never reads pages, searches or passwords, and it does not keep a history.",
  "Android will show a key icon in the status bar while it is on, and asks you to allow it once.",
] as const;

export const SITE_VPN_WARNINGS = [
  "Only one VPN can run at a time. If you use another VPN, turning this on will switch it off.",
  "Private DNS and Secure DNS in Chrome can let sites slip through. Turn them off in Settings for the best result.",
] as const;

export type SiteVpnStep = "consent" | "start" | "on";

/** What the setup screen asks of the owner next. */
export function siteVpnStep(consented: boolean, on: boolean): SiteVpnStep {
  if (on) return "on";
  return consented ? "start" : "consent";
}

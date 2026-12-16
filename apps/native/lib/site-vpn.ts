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

/** Shown in setup when Private DNS names a provider: its lookups skip the filter. Null when fine. */
export function privateDnsWarning(mode: string | null): string | null {
  if (mode !== "hostname") return null;
  return "Private DNS is set to a provider, so websites can slip past the filter. Turn it off or set it to Automatic in Settings.";
}

/** Beast Mode with Site blocking on: the system settings only the owner can switch (ADR 0001). */
export const BEAST_VPN_PROMPT = {
  title: "Keep website blocking on",
  body: "Open VPN settings, tap the gear next to Stillquest, and turn on Always-on VPN and Block connections without VPN. Then the VPN cannot be switched off for the length of the session.",
  action: "Open VPN settings",
  skip: "Not now",
} as const;

/** Whether to offer the always-on VPN prompt when Site blocking is turned on: only while a Beast Mode session runs. */
export function offerAlwaysOnPrompt(session: { mode: string } | null): boolean {
  return session?.mode === "BEAST";
}

export type SiteVpnStep = "consent" | "start" | "on";

/** What the setup screen asks of the owner next. */
export function siteVpnStep(consented: boolean, on: boolean): SiteVpnStep {
  if (on) return "on";
  return consented ? "start" : "consent";
}

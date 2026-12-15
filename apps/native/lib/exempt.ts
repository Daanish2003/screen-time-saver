/**
 * Exempt apps (ticket #54, SPEC-v2 section 4): payment, banking, wallet, phone and SMS apps are never
 * blocked and never count toward Limits. The Kotlin twin is `ExemptApps` in the rules-engine.
 * Pure: the native service only reports what it discovers at runtime (UPI apps, default dialer/SMS).
 */

export type ExemptReason = "BUNDLED" | "UPI" | "DIALER" | "SMS" | "OWNER";

/**
 * Shipped with each release. Must equal packages/wire-fixtures/exempt-bundled.tsv (tested here and in
 * Kotlin). Every id was confirmed against its Google Play listing; see the header of that file.
 */
export const BUNDLED_EXEMPT: string[] = [
  "com.google.android.apps.nbu.paisa.user", // Google Pay
  "com.google.android.apps.walletnfcrel", // Google Wallet
  "com.phonepe.app", // PhonePe
  "net.one97.paytm", // Paytm
  "in.org.npci.upiapp", // BHIM
  "com.sbi.lotusintouch", // YONO SBI
  "com.csam.icici.bank.imobile", // ICICI iMobile
  "com.axis.mobile", // Axis Mobile
  "com.dreamplug.androidapp", // CRED
  "com.freecharge.android", // Freecharge
  "com.mobikwik_new", // MobiKwik
  "com.samsung.android.spay", // Samsung Wallet
  "com.google.android.dialer", // Phone by Google
  "com.google.android.apps.messaging", // Google Messages
];

/** What the native service finds at runtime. */
export interface DiscoveredExempt {
  /** Apps that handle upi://pay. */
  upi: string[];
  dialer: string | null;
  sms: string | null;
}

export const NOTHING_DISCOVERED: DiscoveredExempt = { upi: [], dialer: null, sms: null };

export interface ExemptSources extends Partial<DiscoveredExempt> {
  bundled?: string[];
  /** Apps the owner added. */
  owner?: string[];
}

/** Package to the first source that made it exempt (bundled, UPI, dialer, SMS, owner). */
export function mergeExempt(s: ExemptSources): Map<string, ExemptReason> {
  const out = new Map<string, ExemptReason>();
  const add = (pkgs: (string | null | undefined)[], why: ExemptReason) => {
    for (const p of pkgs) {
      const t = p?.trim();
      if (t && !out.has(t)) out.set(t, why);
    }
  };
  add(s.bundled ?? BUNDLED_EXEMPT, "BUNDLED");
  add(s.upi ?? [], "UPI");
  add([s.dialer], "DIALER");
  add([s.sms], "SMS");
  add(s.owner ?? [], "OWNER");
  return out;
}

/** Reads the service's runtime report: lines "UPI\t<pkg>", "DIALER\t<pkg>", "SMS\t<pkg>". */
export function parseDiscovered(lines: string[]): DiscoveredExempt {
  const out: DiscoveredExempt = { upi: [], dialer: null, sms: null };
  for (const line of lines) {
    const [kind, pkg] = line.split("\t");
    if (!pkg) continue;
    if (kind === "UPI") out.upi.push(pkg);
    else if (kind === "DIALER") out.dialer = pkg;
    else if (kind === "SMS") out.sms = pkg;
  }
  return out;
}

export function exemptReasonText(r: ExemptReason): string {
  switch (r) {
    case "BUNDLED":
      return "Payment, banking, wallet, phone or SMS app: never blocked";
    case "UPI":
      return "UPI payment app found on this phone: never blocked";
    case "DIALER":
      return "Your default phone app: never blocked";
    case "SMS":
      return "Your default SMS app: never blocked";
    case "OWNER":
      return "You marked this app as never blocked";
  }
}

export interface PickerEntry {
  pkg: string;
  label: string;
  blocked: boolean;
  disabled: boolean;
  /** Why the row is disabled; null when it can be toggled. */
  reason: string | null;
}

/** Rows for the Blocklist picker: exempt apps are disabled with a reason and never shown as blocked. */
export function pickerEntries(
  apps: { pkg: string; label: string }[],
  blocked: Set<string>,
  exempt: Map<string, ExemptReason>,
): PickerEntry[] {
  return apps.map((a) => {
    const why = exempt.get(a.pkg);
    return why
      ? { ...a, blocked: false, disabled: true, reason: exemptReasonText(why) }
      : { ...a, blocked: blocked.has(a.pkg), disabled: false, reason: null };
  });
}

/** Android package name: at least two dot-separated segments of letters, digits and underscores. */
export function isValidPackageName(p: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(p);
}

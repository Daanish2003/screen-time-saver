/**
 * Sites (SPEC-v5): a domain plus all its subdomains. Stored as a bare lowercase domain without
 * `www.`. The rules for a valid domain mirror `Sites.normalize` in the Kotlin rules engine, which
 * is what the service checks again at the bridge.
 */
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD = /^([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/** Reduces typed or pasted text (a domain or a full URL) to a Site domain, or null when it is not one. */
export function normalizeSite(input: string): string | null {
  let s = input.trim().toLowerCase();
  const scheme = s.indexOf("://");
  if (scheme >= 0) s = s.slice(scheme + 3);
  s = s.split("/")[0].split("?")[0].split("#")[0];
  s = s
    .slice(s.lastIndexOf("@") + 1)
    .split(":")[0]
    .replace(/\.+$/, "");
  if (s.startsWith("www.")) s = s.slice(4);
  if (s.length > 253) return null;
  const labels = s.split(".");
  if (labels.length < 2) return null;
  if (!labels.every((l) => LABEL.test(l)) || !TLD.test(labels[labels.length - 1])) return null;
  return s;
}

/** Daily Limits and Open Limits do not apply to Sites; returns the reason a Limit target is refused, or null. */
export function limitTargetError(pkg: string | null, sites: readonly string[]): string | null {
  return pkg !== null && sites.includes(pkg)
    ? "Limits do not apply to Sites. A Site can be always blocked, scheduled or gated, but not limited."
    : null;
}

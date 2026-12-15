import type { Block } from "./groups";
import { limit } from "./wire";

export interface LimitRow {
  id: string;
  kind: "minutes" | "opens";
  value: number;
  /** Optional minutes per open (opens Limits only). */
  perOpen: number | null;
  /** Exactly one of pkg / groupId is set. */
  pkg: string | null;
  groupId: string | null;
}

/** Lines mirrored to the service: one versioned JSON line per Limit, Group members resolved. */
export function limitLines(
  limits: LimitRow[],
  blocklist: Block[],
  /** Exempt apps (#54) are left out so their time never triggers a Limit. */
  exempt: ReadonlySet<string> = new Set(),
): string[] {
  const lines: string[] = [];
  for (const l of limits) {
    const pkgs = (
      l.pkg ? [l.pkg] : blocklist.filter((b) => b.groupId === l.groupId).map((b) => b.pkg)
    ).filter((p) => !exempt.has(p));
    if (pkgs.length === 0) continue;
    lines.push(
      limit.encode({
        kind: l.kind === "minutes" ? "MINUTES" : "OPENS",
        value: l.value,
        perOpen: l.perOpen,
        pkgs,
      }),
    );
  }
  return lines;
}

export function describeLimit(l: LimitRow): string {
  if (l.kind === "minutes") return `${l.value} min a day`;
  const opens = `${l.value} ${l.value === 1 ? "open" : "opens"} a day`;
  return l.perOpen ? `${opens}, ${l.perOpen} min each` : opens;
}

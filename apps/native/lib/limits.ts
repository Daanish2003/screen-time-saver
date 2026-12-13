import type { Block } from "./groups";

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

/** Lines mirrored to the service: "KIND value perOpenOr0 pkg,pkg" with Group members resolved. */
export function limitLines(limits: LimitRow[], blocklist: Block[]): string[] {
  const lines: string[] = [];
  for (const l of limits) {
    const pkgs = l.pkg
      ? [l.pkg]
      : blocklist.filter((b) => b.groupId === l.groupId).map((b) => b.pkg);
    if (pkgs.length === 0) continue;
    lines.push(`${l.kind.toUpperCase()} ${l.value} ${l.perOpen ?? 0} ${pkgs.sort().join(",")}`);
  }
  return lines;
}

export function describeLimit(l: LimitRow): string {
  if (l.kind === "minutes") return `${l.value} min a day`;
  const opens = `${l.value} ${l.value === 1 ? "open" : "opens"} a day`;
  return l.perOpen ? `${opens}, ${l.perOpen} min each` : opens;
}

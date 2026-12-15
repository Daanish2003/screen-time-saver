import Blocker from "../../modules/blocker";
import {
  mergeExempt,
  NOTHING_DISCOVERED,
  parseDiscovered,
  type DiscoveredExempt,
  type ExemptReason,
} from "../exempt";
import { getDb } from "./index";

const KEY = "exempt_owner";

/** The owner's own exempt additions: one package per line in the `setting` table. */
export async function loadOwnerExempt(): Promise<string[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM setting WHERE key = ?",
    KEY,
  );
  return row ? row.value.split("\n").filter((p) => p.length > 0) : [];
}

export async function saveOwnerExempt(pkgs: string[]) {
  const db = await getDb();
  const unique = [...new Set(pkgs)].sort();
  await db.runAsync(
    "INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)",
    KEY,
    unique.join("\n"),
  );
  Blocker.setExemptApps(unique);
}

/** Every exempt app on this phone with the reason: bundled, UPI-discovered, default dialer/SMS, owner. */
export async function loadExemptMap(): Promise<Map<string, ExemptReason>> {
  let found: DiscoveredExempt = NOTHING_DISCOVERED;
  try {
    found = parseDiscovered(Blocker.getDiscoveredExempt());
  } catch {
    // a build without the native discovery: the bundled list and owner additions still apply
  }
  return mergeExempt({ ...found, owner: await loadOwnerExempt() });
}

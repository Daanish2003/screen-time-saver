import { isValidPackageName } from "../exempt";
import { loadOwnerExempt, saveOwnerExempt } from "./exempt-store";
import { mirrorBlocklist } from "./rules";

/** Owner edits to the exempt list; they re-mirror the Blocklist. (Reads live in ./exempt-store, which ./rules imports.) */

/** Owner marks an app as never blocked. Returns false for something that is not a package name. */
export async function addOwnerExempt(pkg: string): Promise<boolean> {
  const p = pkg.trim();
  if (!isValidPackageName(p)) return false;
  await saveOwnerExempt([...(await loadOwnerExempt()), p]);
  await mirrorBlocklist(); // Limits drop the app
  return true;
}

export async function removeOwnerExempt(pkg: string) {
  await saveOwnerExempt((await loadOwnerExempt()).filter((p) => p !== pkg));
  await mirrorBlocklist();
}

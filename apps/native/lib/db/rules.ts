import Blocker from "../../modules/blocker";
import { applyPreset, type Block, type BlocklistState, type Group } from "../groups";
import { getDb } from "./index";

export interface BlockRow extends Block {
  label: string | null;
}

export async function loadRules(): Promise<{ blocklist: BlockRow[]; groups: Group[] }> {
  const db = await getDb();
  const blocklist = await db.getAllAsync<{
    pkg: string;
    label: string | null;
    group_id: string | null;
  }>("SELECT pkg, label, group_id FROM block ORDER BY pkg");
  const groups = await db.getAllAsync<Group>("SELECT id, name FROM app_group ORDER BY name");
  return {
    blocklist: blocklist.map((b) => ({ pkg: b.pkg, label: b.label, groupId: b.group_id })),
    groups,
  };
}

/** The service reads only the package list; the Blocklist in SQLite is the source of truth. */
export async function mirrorBlocklist() {
  const db = await getDb();
  const rows = await db.getAllAsync<{ pkg: string }>("SELECT pkg FROM block");
  Blocker.setBlocklist(rows.map((r) => r.pkg));
}

export async function setBlocked(pkg: string, label: string | null, blocked: boolean) {
  const db = await getDb();
  if (blocked) {
    await db.runAsync(
      "INSERT OR IGNORE INTO block (pkg, label, group_id, updated_at) VALUES (?, ?, NULL, ?)",
      pkg,
      label,
      Date.now(),
    );
  } else {
    await db.runAsync("DELETE FROM block WHERE pkg = ?", pkg);
  }
  await mirrorBlocklist();
}

export async function addPresetGroup(
  name: string,
  members: string[],
  labels: Record<string, string>,
) {
  const db = await getDb();
  const current = await loadRules();
  const state: BlocklistState = { blocklist: current.blocklist, groups: current.groups };
  const group = { id: globalThis.crypto.randomUUID(), name };
  if (applyPreset(state, group, members) === state) return;
  const now = Date.now();
  await db.runAsync(
    "INSERT INTO app_group (id, name, updated_at) VALUES (?, ?, ?)",
    group.id,
    name,
    now,
  );
  for (const m of members) {
    await db.runAsync(
      `INSERT INTO block (pkg, label, group_id, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(pkg) DO UPDATE SET group_id = excluded.group_id, updated_at = excluded.updated_at`,
      m,
      labels[m] ?? null,
      group.id,
      now,
    );
  }
  await mirrorBlocklist();
}

export async function deleteGroup(id: string) {
  const db = await getDb();
  await db.runAsync(
    "UPDATE block SET group_id = NULL, updated_at = ? WHERE group_id = ?",
    Date.now(),
    id,
  );
  await db.runAsync("DELETE FROM app_group WHERE id = ?", id);
}

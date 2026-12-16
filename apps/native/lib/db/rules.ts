import { mirrorStreakSoon } from "./streak";
import Blocker from "../../modules/blocker";
import { newId } from "../uuid";
import { limitLines, type LimitRow } from "../limits";
import {
  applyPreset,
  type Block,
  type BlocklistState,
  type Group,
  type SiteBlock,
} from "../groups";
import { getDb } from "./index";
import { mirrorSchedules } from "./schedules";
import { loadExemptMap } from "./exempt-store";
import { mirrorHabitGates } from "./habit-gates";
import { limitTargetError, normalizeSite } from "../sites";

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
  await mirrorLimits(); // Group membership may have changed
}

export async function loadSites(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ domain: string }>("SELECT domain FROM site ORDER BY domain");
  return rows.map((r) => r.domain);
}

/** Sites with the Group each sits in (SPEC-v5: Groups mix apps and Sites). */
export async function loadSiteBlocks(): Promise<SiteBlock[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ domain: string; group_id: string | null }>(
    "SELECT domain, group_id FROM site ORDER BY domain",
  );
  return rows.map((r) => ({ domain: r.domain, groupId: r.group_id }));
}

/** Puts a Site in a Group, or out of any (null). A Site has at most one Group. */
export async function setSiteGroup(domain: string, groupId: string | null) {
  const db = await getDb();
  await db.runAsync(
    "UPDATE site SET group_id = ?, updated_at = ? WHERE domain = ?",
    groupId,
    Date.now(),
    domain,
  );
  await mirrorSchedules(); // Group Schedules now cover (or stop covering) this Site
}

/** The service reads only the domain list; the site table is the source of truth. */
export async function mirrorSites() {
  Blocker.setSites(await loadSites());
}

/** Adds a Site from typed or pasted text; false when it is not a domain. */
export async function addSite(input: string): Promise<boolean> {
  const domain = normalizeSite(input);
  if (!domain) return false;
  const db = await getDb();
  await db.runAsync(
    "INSERT OR IGNORE INTO site (domain, updated_at) VALUES (?, ?)",
    domain,
    Date.now(),
  );
  await mirrorSites();
  return true;
}

export async function removeSite(domain: string) {
  const db = await getDb();
  await db.runAsync("DELETE FROM site WHERE domain = ?", domain);
  // Rules keyed by the domain go with it: a Schedule would otherwise keep blocking a removed Site.
  await db.runAsync("DELETE FROM block_gate WHERE pkg = ?", domain);
  await db.runAsync("DELETE FROM schedule WHERE pkg = ?", domain);
  await mirrorSites();
  await mirrorSchedules();
  await mirrorHabitGates();
}

export async function loadLimits(): Promise<LimitRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    kind: "minutes" | "opens";
    value: number;
    per_open: number | null;
    pkg: string | null;
    group_id: string | null;
  }>("SELECT id, kind, value, per_open, pkg, group_id FROM limit_rule ORDER BY updated_at");
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    value: r.value,
    perOpen: r.per_open,
    pkg: r.pkg,
    groupId: r.group_id,
  }));
}

/** Limits with Group members resolved; the service keeps its own counters against them. */
export async function mirrorLimits() {
  const db = await getDb();
  const blocks = await db.getAllAsync<{ pkg: string; group_id: string | null }>(
    "SELECT pkg, group_id FROM block",
  );
  Blocker.setLimits(
    limitLines(
      await loadLimits(),
      blocks.map((b) => ({ pkg: b.pkg, groupId: b.group_id })),
      new Set((await loadExemptMap()).keys()), // exempt apps never count toward a Limit
    ),
  );
  await mirrorSchedules(); // Group membership resolves Schedule targets too
  await mirrorHabitGates(); // a removed Block drops its gate
  mirrorStreakSoon(); // Limits decide the Streak
}

export async function addLimit(limit: Omit<LimitRow, "id">) {
  const refused = limitTargetError(limit.pkg, await loadSites());
  if (refused) throw new Error(refused);
  const db = await getDb();
  await db.runAsync(
    "INSERT INTO limit_rule (id, kind, value, per_open, pkg, group_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    newId(),
    limit.kind,
    limit.value,
    limit.kind === "opens" ? limit.perOpen : null,
    limit.pkg,
    limit.groupId,
    Date.now(),
  );
  await mirrorLimits();
}

export async function deleteLimit(id: string) {
  const db = await getDb();
  await db.runAsync("DELETE FROM limit_rule WHERE id = ?", id);
  await mirrorLimits();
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
    await db.runAsync("DELETE FROM block_gate WHERE pkg = ?", pkg);
    await db.runAsync("DELETE FROM block WHERE pkg = ?", pkg);
  }
  await mirrorBlocklist();
}

export async function addPresetGroup(
  name: string,
  members: string[],
  labels: Record<string, string>,
  siteDomains: string[] = [],
) {
  const db = await getDb();
  const current = await loadRules();
  const state: BlocklistState = {
    blocklist: current.blocklist,
    groups: current.groups,
    sites: await loadSiteBlocks(),
  };
  const group = { id: newId(), name };
  if (applyPreset(state, group, members, siteDomains) === state) return;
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
  for (const domain of siteDomains) {
    await db.runAsync(
      `INSERT INTO site (domain, group_id, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(domain) DO UPDATE SET group_id = excluded.group_id, updated_at = excluded.updated_at`,
      domain,
      group.id,
      now,
    );
  }
  await mirrorBlocklist();
  if (siteDomains.length > 0) await mirrorSites();
}

export async function deleteGroup(id: string) {
  const db = await getDb();
  await db.runAsync(
    "UPDATE block SET group_id = NULL, updated_at = ? WHERE group_id = ?",
    Date.now(),
    id,
  );
  await db.runAsync(
    "UPDATE site SET group_id = NULL, updated_at = ? WHERE group_id = ?",
    Date.now(),
    id,
  );
  await db.runAsync("DELETE FROM app_group WHERE id = ?", id);
  await mirrorLimits();
}

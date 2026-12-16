import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import { habitDb } from "./db/habits";
import { loadExemptMap, loadOwnerExempt } from "./db/exempt-store";
import { loadLimits, loadRules, loadSiteBlocks, type BlockRow } from "./db/rules";
import { todayUsage } from "./db/usage";
import type { ExemptReason } from "./exempt";
import { loadHabitGates } from "./habit-gate";
import { loadHabits } from "./habit-store";
import type { Habit } from "./habits";
import type { Group, SiteBlock } from "./groups";
import { loadInstalledApps, type InstalledApp } from "./installed-apps";
import type { LimitRow } from "./limits";
import { reporter } from "./log";

/** Everything the Apps tab reads (Blocklist, Groups, Limits, exempt apps, today's usage), loaded on focus. */
export function useAppsData() {
  const [blocklist, setBlocklist] = useState<BlockRow[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [siteBlocks, setSiteBlocks] = useState<SiteBlock[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [exempt, setExempt] = useState<Map<string, ExemptReason>>(new Map());
  const [ownerExempt, setOwnerExempt] = useState<string[]>([]);
  const [limits, setLimits] = useState<LimitRow[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [gates, setGates] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const r = await loadRules();
    setBlocklist(r.blocklist);
    setGroups(r.groups);
    setSiteBlocks(await loadSiteBlocks());
    setLimits(await loadLimits());
    const hdb = await habitDb();
    setHabits((await loadHabits(hdb)).filter((h) => h.archivedAt === null));
    setGates(Object.fromEntries((await loadHabitGates(hdb)).map((g) => [g.pkg, g.habitId])));
    setExempt(await loadExemptMap());
    setOwnerExempt(await loadOwnerExempt());
    setUsage(Object.fromEntries((await todayUsage()).map((u) => [u.pkg, u.ms])));
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      try {
        setInstalled(loadInstalledApps());
      } catch {
        // picker stays empty
      }
      refresh().catch(reporter("apps"));
    }, [refresh]),
  );

  const labels = useMemo(
    () => Object.fromEntries(installed.map((a) => [a.pkg, a.label])),
    [installed],
  );
  const sites = useMemo(() => siteBlocks.map((s) => s.domain), [siteBlocks]);
  const blocked = useMemo(() => new Set(blocklist.map((b) => b.pkg)), [blocklist]);

  return {
    loaded,
    blocklist,
    groups,
    sites,
    siteBlocks,
    usage,
    installed,
    exempt,
    ownerExempt,
    limits,
    habits,
    gates,
    labels,
    blocked,
    refresh,
  };
}

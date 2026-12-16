import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import { useOnDataChanged } from "./data-events";
import { recentBlockEvents } from "./db";
import { recentSessions } from "./db/focus";
import { refreshProgress } from "./db/progress";
import { loadSettings } from "./db/settings";
import { todayUsage } from "./db/usage";
import { reporter } from "./log";
import type { ProgressResult } from "./progress";
import { buildTrail, companionStateFor, weeklyGoals } from "./quest-map";
import { DEFAULT_SETTINGS } from "./settings";
import { minutes, type DailyUsage } from "./usage";
import { useCompanionState } from "./use-companion-state";
import { useInstalledLabels } from "./use-installed-labels";
import type { BlockEventRow, SessionRecordRow } from "./wire";

/** Everything the Home tab shows, loaded on focus and derived; the screen only lays it out. */
export function useHomeData() {
  const [rows, setRows] = useState<DailyUsage[]>([]);
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [sessions, setSessions] = useState<SessionRecordRow[]>([]);
  const [blocks, setBlocks] = useState<BlockEventRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { labels, reload } = useInstalledLabels();
  const [goal, setGoal] = useState(DEFAULT_SETTINGS.dailyGoalMinutes);

  const reloadProgress = useCallback(() => {
    refreshProgress()
      .then(async (p) => {
        // After refreshProgress, which drains finished sessions into SQLite.
        setSessions(await recentSessions(50));
        setBlocks(await recentBlockEvents(50));
        setProgress(p);
      })
      .catch(reporter("index"));
  }, []);
  // A Habit log on Today moves XP, Level and streak: reload them at once.
  useOnDataChanged(reloadProgress);

  // On open (and whenever the tab regains focus): roll Stays and reconcile with UsageStats.
  useFocusEffect(
    useCallback(() => {
      todayUsage()
        .then((r) => {
          setRows(r);
          setLoaded(true);
        })
        .catch(reporter("index"));
      reloadProgress();
      loadSettings()
        .then((st) => setGoal(st.dailyGoalMinutes))
        .catch(reporter("index"));
      reload();
    }, [reload, reloadProgress]),
  );

  const total = minutes(rows.reduce((sum, r) => sum + r.ms, 0));
  const top = useMemo(() => [...rows].sort((a, b) => b.ms - a.ms).slice(0, 6), [rows]);
  const quests = useMemo(() => progress?.quests ?? [], [progress]);
  const trail = useMemo(
    () => buildTrail({ quests, usedMin: total, goalMin: goal }),
    [quests, total, goal],
  );
  const weekly = useMemo(() => weeklyGoals(quests), [quests]);
  const daily = quests.filter((q) => q.period === "daily");
  const baseMood = companionStateFor({
    usedMin: total,
    goalMin: goal,
    dailyDone: daily.filter((q) => q.done).length,
    dailyTotal: daily.length,
  });
  // Rewards (level-up, badge, finished session) also fire haptics and sound from here.
  const reward = useCompanionState({ progress, sessions, blocks });
  const mood = reward === "celebrating" ? reward : baseMood;

  return { loaded, total, goal, over: total > goal, top, labels, progress, trail, weekly, mood };
}

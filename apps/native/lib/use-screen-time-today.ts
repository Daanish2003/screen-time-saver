import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { todayUsage } from "./db/usage";
import { loadSettings } from "./db/settings";
import { reporter } from "./log";
import { DEFAULT_SETTINGS } from "./settings";
import { minutes } from "./usage";

/** Today's screen time in minutes and the daily goal from Settings, reloaded on focus. */
export function useScreenTimeToday() {
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_SETTINGS.dailyGoalMinutes);
  useFocusEffect(
    useCallback(() => {
      todayUsage()
        .then((rows) => setTotal(minutes(rows.reduce((sum, r) => sum + r.ms, 0))))
        .catch(reporter("progress"));
      loadSettings()
        .then((s) => setGoal(s.dailyGoalMinutes))
        .catch(reporter("progress"));
    }, []),
  );
  return { total, goal };
}

import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { habitDb } from "./db/habits";
import { reporter } from "./log";
import { loadProgressTab, type ProgressTab } from "./progress-tab-store";

/** The Progress tab's data (wheel, Goals, trends, Rank, Stats, recovery), reloaded on focus. */
export function useProgressTab() {
  const [data, setData] = useState<ProgressTab | null>(null);
  useFocusEffect(
    useCallback(() => {
      habitDb()
        .then((db) => loadProgressTab(db, Date.now()))
        .then(setData)
        .catch(reporter("progress-tab"));
    }, []),
  );
  return data;
}

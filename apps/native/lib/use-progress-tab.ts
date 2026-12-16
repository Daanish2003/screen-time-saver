import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { useOnDataChanged } from "./data-events";
import { habitDb } from "./db/habits";
import { reporter } from "./log";
import { loadProgressTab, type ProgressTab } from "./progress-tab-store";

/** The Progress tab's data (wheel, Goals, trends, Rank, Stats, recovery), reloaded on focus. */
export function useProgressTab() {
  const [data, setData] = useState<ProgressTab | null>(null);
  const load = useCallback(() => {
    habitDb()
      .then((db) => loadProgressTab(db, Date.now()))
      .then(setData)
      .catch(reporter("progress-tab"));
  }, []);
  useFocusEffect(load);
  // A log made on this screen refreshes Rank, Level and Stats without leaving it.
  useOnDataChanged(load);
  return data;
}

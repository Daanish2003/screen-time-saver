import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import Blocker from "../modules/blocker";
import { loadInsights } from "./db/insights";
import type { Insights } from "./insights";
import { reporter } from "./log";
import { buildStatTiles } from "./quest-map";
import { useInstalledLabels } from "./use-installed-labels";

/** The Insights tab's data: the last 7 days, app labels and the stat tiles; also schedules the Sunday report. */
export function useInsightsData() {
  const [data, setData] = useState<Insights | null>(null);
  const { labels, reload } = useInstalledLabels();

  useFocusEffect(
    useCallback(() => {
      loadInsights().then(setData).catch(reporter("insights"));
      reload();
      try {
        Blocker.scheduleSundayReport();
      } catch {
        // keeps working on a build without the native scheduler
      }
    }, [reload]),
  );

  const tiles = useMemo(() => (data ? buildStatTiles(data, labels) : []), [data, labels]);
  return { data, labels, tiles };
}

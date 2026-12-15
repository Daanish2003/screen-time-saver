import { useCallback, useState } from "react";

import { loadInstalledApps } from "./installed-apps";

/** Package to display name for the installed apps; falls back to package names when the list is unavailable. */
export function useInstalledLabels(): { labels: Record<string, string>; reload: () => void } {
  const [labels, setLabels] = useState<Record<string, string>>({});
  const reload = useCallback(() => {
    try {
      setLabels(Object.fromEntries(loadInstalledApps().map((a) => [a.pkg, a.label])));
    } catch {
      // labels fall back to package names
    }
  }, []);
  return { labels, reload };
}

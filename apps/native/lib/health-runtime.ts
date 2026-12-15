import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import Blocker from "../modules/blocker";
import { checkHealth, type Gap, type GapStore, memoryGapStore } from "./health";

const GAPS_KEY = "unprotected_gaps";

/**
 * Gaps live in the blocker module's key/value store for now. Swap this for a SQLite-backed
 * GapStore once the database exists (ticket #21); callers only see the GapStore interface.
 */
export function nativeGapStore(): GapStore {
  const read = (): Gap[] => {
    try {
      return JSON.parse(Blocker.getItem(GAPS_KEY) ?? "[]") as Gap[];
    } catch {
      return [];
    }
  };
  return {
    list: read,
    upsert(gap) {
      const mem = memoryGapStore(read());
      mem.upsert(gap);
      Blocker.setItem(GAPS_KEY, JSON.stringify(mem.list()));
    },
  };
}

/** Run on every app open and foreground: records gaps and keeps the notification in step. */
export function runHealthCheck(): { blockingOff: boolean } {
  // No-op while running or while a permission is missing; brings the service back after a crash or force-stop.
  Blocker.startBlocking();
  const health = checkHealth(
    {
      serviceEnabled: Blocker.isServiceEnabled(),
      lastHeartbeat: Blocker.getHeartbeat(),
      now: Date.now(),
    },
    nativeGapStore(),
  );
  if (health.blockingOff) Blocker.showBlockingOffNotification();
  else Blocker.cancelBlockingOffNotification();
  return health;
}

/** Re-checks on mount, when the app returns to the foreground, and every few seconds while open. */
export function useBlockingHealth() {
  const [blockingOff, setBlockingOff] = useState(false);
  const check = useCallback(() => setBlockingOff(runHealthCheck().blockingOff), []);
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (id) clearInterval(id);
      id = null;
    };
    const start = () => {
      stop();
      id = setInterval(check, 5000);
    };
    const first = setTimeout(check, 0);
    if (AppState.currentState === "active") start();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        check();
        start();
      } else stop();
    });
    return () => {
      clearTimeout(first);
      stop();
      sub.remove();
    };
  }, [check]);
  return { blockingOff, recheck: check };
}

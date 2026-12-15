import { reporter } from "./log";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import Blocker from "../modules/blocker";
import { parseSession, sessionNeedsAlert, type Session } from "./focus";
import { drainSessionOutcomes } from "./db/focus";

/**
 * Follows the native session once a second: the countdown, outcomes moving into SQLite when a
 * session ends, and the loud alert if the service is switched off during one.
 */
export function useFocusSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [finishedTick, setFinishedTick] = useState(0);

  const refresh = useCallback(() => {
    const s = parseSession(Blocker.getSession());
    setNow(Date.now());
    setSession((prev) => {
      if (prev && !s) {
        drainSessionOutcomes()
          .then(() => setFinishedTick((t) => t + 1))
          .catch(reporter("focus-runtime"));
      }
      return s;
    });
    if (sessionNeedsAlert(s, Blocker.isServiceEnabled())) Blocker.showSessionAlert();
  }, []);

  useEffect(() => {
    // Poll only while the app is in front: a background interval keeps the process busy for nothing.
    let id: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (id) clearInterval(id);
      id = null;
    };
    const start = () => {
      stop();
      id = setInterval(refresh, 1000);
    };
    const first = setTimeout(refresh, 0);
    if (AppState.currentState === "active") start();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") {
        refresh();
        start();
      } else stop();
    });
    drainSessionOutcomes().catch(reporter("focus-runtime"));
    return () => {
      clearTimeout(first);
      stop();
      sub.remove();
    };
  }, [refresh]);

  return { session, now, refresh, finishedTick };
}

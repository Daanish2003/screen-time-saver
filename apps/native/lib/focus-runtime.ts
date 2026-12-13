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
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 1000);
    const sub = AppState.addEventListener("change", (st) => st === "active" && refresh());
    drainSessionOutcomes().catch(reporter("focus-runtime"));
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [refresh]);

  return { session, now, refresh, finishedTick };
}

import { useCallback, useEffect, useState } from "react";

import { habitDb } from "./db/habits";
import { loadGoals } from "./goal-store";
import { reporter } from "./log";
import { claimMoLine, moLineFor, pickMoEvent, type MoEvent } from "./mo-line";
import { dayOf } from "./usage";

/**
 * Mo's one line for today, only on an event; dismissing it does not bring another.
 * A Goal finished today is an event too.
 */
export function useMoLine() {
  const [moLine, setMoLine] = useState<string | null>(null);
  const sayMo = useCallback((events: MoEvent[], areaId: string) => {
    const event = pickMoEvent(events);
    if (!event) return;
    habitDb()
      .then((db) => claimMoLine(db, dayOf(Date.now())))
      .then((ok) => {
        if (ok) setMoLine(moLineFor(event, areaId));
      })
      .catch(reporter("mo"));
  }, []);
  useEffect(() => {
    habitDb()
      .then(async (db) => {
        const day = dayOf(Date.now());
        const done = (await loadGoals(db)).find(
          (g) => g.finishedAt !== null && dayOf(g.finishedAt) === day,
        );
        if (done) sayMo(["goal"], done.areaId);
      })
      .catch(reporter("mo"));
  }, [sayMo]);
  return { moLine, sayMo, dismissMo: () => setMoLine(null) };
}

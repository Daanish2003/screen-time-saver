/** An Unprotected gap: from the last Heartbeat to the moment the app noticed the service was off. */
export type Gap = {
  start: number;
  end: number;
  /** "payment" for a Payment mode pause (on purpose); absent for a real outage. */
  kind?: "payment";
};

/** Small seam so gaps can move to SQLite later (ticket #21 sets that up) without touching callers. */
export interface GapStore {
  list(): Gap[];
  /** Insert a gap, or replace the one with the same start (the same outage seen again later). */
  upsert(gap: Gap): void;
}

export function memoryGapStore(initial: Gap[] = []): GapStore {
  let gaps = [...initial];
  return {
    list: () => [...gaps],
    upsert(gap) {
      gaps = [...gaps.filter((g) => g.start !== gap.start), gap].sort((a, b) => a.start - b.start);
    },
  };
}

export type HealthInput = {
  serviceEnabled: boolean;
  /** Epoch millis of the service's last Heartbeat, or null if it never ran. */
  lastHeartbeat: number | null;
  now: number;
};

export function checkHealth(input: HealthInput, store: GapStore): { blockingOff: boolean } {
  if (input.serviceEnabled) return { blockingOff: false };
  if (input.lastHeartbeat !== null) {
    store.upsert({ start: input.lastHeartbeat, end: input.now });
  }
  return { blockingOff: true };
}

import { useEffect, useRef } from "react";

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribes to "a log changed the data"; returns the unsubscribe function. */
export function onDataChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Call after any write that other mounted screens or cards show (a Habit or number log). */
export function notifyDataChanged(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // One failing subscriber must not stop the others.
    }
  }
}

/** Runs [fn] whenever data changes elsewhere on screen, so cards refresh without a re-focus. */
export function useOnDataChanged(fn: Listener): void {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => onDataChanged(() => ref.current()), []);
}

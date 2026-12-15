import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { loadAreas } from "./area-store";
import type { Area } from "./areas";
import { mirrorHabitGates } from "./db/habit-gates";
import { habitDb } from "./db/habits";
import { allProgressEvents } from "./db/progress-events";
import { getIdentity, loadHabitLogs, loadHabits, logHabit, type Identity } from "./habit-store";
import {
  nextInStack,
  todaysHabits,
  type Habit,
  type HabitLevel,
  type HabitLog,
  type HabitStatus,
} from "./habits";
import { reporter } from "./log";
import { identityScore } from "./progress-events";
import { habitTargets, isReviewDue, reviewedWeeks } from "./weekly-review";
import { dayOf } from "./usage";

export interface TodayHabit {
  habit: Habit;
  status: HabitStatus;
  /** The level the Habit is aimed at: Starter after a "shrink" in the Weekly review. */
  target: HabitLevel;
}

/** Identity and today's Habits for the Today screen, reloaded on focus. */
export function useHabitsData() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [targets, setTargets] = useState<Record<string, HabitLevel>>({});
  const [score, setScore] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");
  const [reviewDue, setReviewDue] = useState(false);
  /** The Habit logged last on this screen: its stacked Habit becomes the next card. */
  const [justLogged, setJustLogged] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const db = await habitDb();
    setIdentity(await getIdentity(db));
    setHabits(await loadHabits(db));
    setAreas(await loadAreas(db));
    setLogs(await loadHabitLogs(db));
    setTargets(await habitTargets(db));
    const now = Date.now();
    setScore(identityScore(await allProgressEvents(), now));
    const day = dayOf(now);
    setToday(day);
    setReviewDue(isReviewDue(day, await reviewedWeeks(db)));
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload().catch(reporter("habits"));
    }, [reload]),
  );

  const log = useCallback(
    async (habitId: string, level: HabitLevel) => {
      await logHabit(await habitDb(), habitId, level, Date.now());
      await mirrorHabitGates().catch(reporter("habit-gates")); // logging clears its gates now
      setJustLogged(habitId);
      await reload();
    },
    [reload],
  );

  const list: TodayHabit[] = loaded
    ? todaysHabits(habits, logs, today)
        // A hidden Area leaves Today alone; its Habits are kept.
        .filter((t) => !areas.find((a) => a.id === t.habit.areaId)?.hidden)
        .map((t) => ({
          ...t,
          target: targets[t.habit.id] ?? "full",
        }))
    : [];
  const nextHabit = loaded && justLogged ? nextInStack(habits, logs, justLogged, today) : null;
  return {
    loaded,
    identity,
    habits,
    areas,
    logs,
    today: list,
    log,
    reload,
    reviewDue,
    identityScore: score,
    /** The Habit stacked after the one just logged, still due: shown as the next card. */
    next: nextHabit ? { habit: nextHabit, target: targets[nextHabit.id] ?? "full" } : null,
  };
}

import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { mirrorHabitGates } from "./db/habit-gates";
import { habitDb } from "./db/habits";
import { getIdentity, loadHabitLogs, loadHabits, logHabit, type Identity } from "./habit-store";
import {
  todaysHabits,
  type Habit,
  type HabitLevel,
  type HabitLog,
  type HabitStatus,
} from "./habits";
import { reporter } from "./log";
import { isReviewDue, reviewedWeeks } from "./weekly-review";
import { dayOf } from "./usage";

export interface TodayHabit {
  habit: Habit;
  status: HabitStatus;
}

/** Identity and today's Habits for the Today screen, reloaded on focus. */
export function useHabitsData() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");
  const [reviewDue, setReviewDue] = useState(false);

  const reload = useCallback(async () => {
    const db = await habitDb();
    setIdentity(await getIdentity(db));
    setHabits(await loadHabits(db));
    setLogs(await loadHabitLogs(db));
    const day = dayOf(Date.now());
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
      await reload();
    },
    [reload],
  );

  const list: TodayHabit[] = loaded ? todaysHabits(habits, logs, today) : [];
  return { loaded, identity, habits, logs, today: list, log, reload, reviewDue };
}

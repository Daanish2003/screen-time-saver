import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { notifyDataChanged } from "./data-events";
import { loadAreas } from "./area-store";
import { planHabitIds } from "./daily-plan";
import { isDailyPlanEnabled, loadPlan } from "./daily-plan-store";
import { loadGoals } from "./goal-store";
import type { Area } from "./areas";
import { mirrorHabitGates } from "./db/habit-gates";
import { habitDb } from "./db/habits";
import type { SqlDb } from "./db/sql-writer";
import { loadMeasurementEntries, loadMeasurements, logMeasurement } from "./measurement-store";
import { loggedThisWeek, weeklyStreak, type Measurement } from "./measurements";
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
import { mirrorNextUpWidget } from "./next-up-widget-runtime";
import { loadPromptSetMap } from "./prompt-set-store";
import { identityScore } from "./progress-events";
import { habitTargets, isReviewDue, reviewedWeeks } from "./weekly-review";
import { dayOf } from "./usage";

/** The daily plan only orders Next up, and only when switched on. */
async function plannedHabitIds(db: SqlDb, day: string): Promise<string[]> {
  if (!(await isDailyPlanEnabled(db))) return [];
  const goals = (await loadGoals(db)).map((g) => ({
    milestoneIds: g.milestones.map((m) => m.id),
    habitIds: g.habitIds,
  }));
  return planHabitIds(await loadPlan(db, day), goals);
}

/** Pushes Next up to the home-screen widget; a failure is reported, never thrown. */
function mirrorWidget(input: Parameters<typeof mirrorNextUpWidget>[0]): void {
  try {
    mirrorNextUpWidget(input);
  } catch (e) {
    reporter("widget")(e);
  }
}

export interface TodayHabit {
  habit: Habit;
  status: HabitStatus;
  /** The level the Habit is aimed at: Starter after a "shrink" in the Weekly review. */
  target: HabitLevel;
  /** The Habit's number, when it has one: Today shows a number field instead of a plain tap. */
  measurement: Measurement | null;
}

/** Identity and today's Habits for the Today screen, reloaded on focus. */
export function useHabitsData() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [targets, setTargets] = useState<Record<string, HabitLevel>>({});
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [entryDays, setEntryDays] = useState<Record<string, string[]>>({});
  const [promptSets, setPromptSets] = useState<Record<string, string>>({});
  const [planned, setPlanned] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState("");
  const [reviewDue, setReviewDue] = useState(false);
  /** The Habit logged last on this screen: its stacked Habit becomes the next card. */
  const [justLogged, setJustLogged] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const db = await habitDb();
    setIdentity(await getIdentity(db));
    const loadedHabits = await loadHabits(db);
    setHabits(loadedHabits);
    setAreas(await loadAreas(db));
    const loadedLogs = await loadHabitLogs(db);
    setLogs(loadedLogs);
    setTargets(await habitTargets(db));
    const loadedMeasurements = await loadMeasurements(db);
    setMeasurements(loadedMeasurements);
    const days: Record<string, string[]> = {};
    for (const e of await loadMeasurementEntries(db)) (days[e.habitId] ??= []).push(e.day);
    setEntryDays(days);
    setPromptSets(await loadPromptSetMap(db));
    const now = Date.now();
    setScore(identityScore(await allProgressEvents(), now));
    const day = dayOf(now);
    setToday(day);
    setPlanned(await plannedHabitIds(db, day));
    mirrorWidget({
      habits: loadedHabits,
      logs: loadedLogs,
      measurements: loadedMeasurements,
      today: day,
    });
    setReviewDue(isReviewDue(day, await reviewedWeeks(db)));
    setLoaded(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload().catch(reporter("habits"));
    }, [reload]),
  );

  /** Runs [write], then clears gates (logging clears them now), remembers the Habit and reloads. */
  const afterLog = useCallback(
    async (habitId: string, write: (db: SqlDb) => Promise<unknown>) => {
      await write(await habitDb());
      await mirrorHabitGates().catch(reporter("habit-gates"));
      setJustLogged(habitId);
      await reload();
      notifyDataChanged();
    },
    [reload],
  );

  const log = useCallback(
    (habitId: string, level: HabitLevel) =>
      afterLog(habitId, (db) => logHabit(db, habitId, level, Date.now())),
    [afterLog],
  );

  const logNumber = useCallback(
    (habitId: string, value: number) => {
      const now = Date.now();
      return afterLog(habitId, (db) => logMeasurement(db, habitId, value, dayOf(now), now));
    },
    [afterLog],
  );

  const list: TodayHabit[] = loaded
    ? todaysHabits(habits, logs, today)
        // A hidden Area leaves Today alone; its Habits are kept.
        .filter((t) => !areas.find((a) => a.id === t.habit.areaId)?.hidden)
        .map((t) => {
          const measurement = measurements.find((m) => m.habitId === t.habit.id) ?? null;
          const days = entryDays[t.habit.id] ?? [];
          // A weekly Habit is done for the whole week and keeps never-miss-two-weeks.
          const status: HabitStatus =
            measurement?.cadence === "weekly"
              ? {
                  ...t.status,
                  doneToday: loggedThisWeek(days, today),
                  streak: weeklyStreak(days, today),
                  recovery: "none",
                  recoveryPrompt: null,
                }
              : t.status;
          const target: HabitLevel = targets[t.habit.id] ?? "full";
          return { ...t, status, measurement, target };
        })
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
    logNumber,
    reload,
    /** Habit id to prompt set id, for Habits that carry a reflection. */
    promptSets,
    reviewDue,
    /** Habit ids the daily plan puts first in Next up (empty when the plan is off). */
    planned,
    identityScore: score,
    /** The Habit stacked after the one just logged, still due: shown as the next card. */
    next: nextHabit ? { habit: nextHabit, target: targets[nextHabit.id] ?? "full" } : null,
  };
}

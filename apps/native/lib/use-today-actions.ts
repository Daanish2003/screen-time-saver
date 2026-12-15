import { useRouter } from "expo-router";
import { useState } from "react";

import { reporter } from "./log";
import type { HabitLevel } from "./habits";
import { levelForValue } from "./measurements";
import type { MoEvent } from "./mo-line";
import { answersFirst, logEvents, xpMessage } from "./today-hero";
import type { TodayHabit } from "./use-habits-data";

interface Deps {
  today: TodayHabit[];
  heroId: string | undefined;
  promptSets: Record<string, string>;
  log: (id: string, level: HabitLevel) => Promise<void>;
  logNumber: (id: string, value: number) => Promise<void>;
  sayMo: (events: MoEvent[], areaId: string) => void;
  onXp: (message: string) => void;
}

/** Logging orchestration for Today: Mo line, XP toast, reflection routing, number entry. */
export function useTodayActions(d: Deps) {
  const router = useRouter();
  const [numberText, setNumberText] = useState("");

  const doLog = (id: string, level: HabitLevel) => {
    const t = d.today.find((x) => x.habit.id === id);
    const events = logEvents(t, d.heroId);
    return d
      .log(id, level)
      .then(() => {
        if (t) d.sayMo(events, t.habit.areaId);
        d.onXp(xpMessage(level));
        // A communication Habit offers a skippable reflection once it is logged.
        if (d.promptSets[id] === "communication") router.push(`/reflect?habitId=${id}`);
      })
      .catch(reporter("habits"));
  };

  const doLogNumber = (id: string) => {
    const value = Number(numberText.replace(",", "."));
    if (numberText.trim() === "" || !Number.isFinite(value)) return;
    const t = d.today.find((x) => x.habit.id === id);
    const events = logEvents(t, d.heroId);
    d.logNumber(id, value)
      .then(() => {
        if (t) d.sayMo(events, t.habit.areaId);
        setNumberText("");
        // Full at (or past) the target earns the full XP; below it, the Starter amount.
        d.onXp(xpMessage(t?.measurement ? levelForValue(t.measurement, value) : "starter"));
      })
      .catch(reporter("habits"));
  };

  /** Tap on a plain Habit: answer first, else log it at its target level. */
  const tapHabit = (id: string, target: HabitLevel) =>
    answersFirst(d.promptSets, id) ? router.push(`/reflect?habitId=${id}`) : doLog(id, target);

  return { numberText, setNumberText, doLog, doLogNumber, tapHabit };
}

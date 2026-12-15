import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { HabitForm } from "@/components/habit-form";
import { QButton, QCard, QScreen, QText } from "@/components/ui";
import { mirrorHabitGates } from "@/lib/db/habit-gates";
import { habitDb } from "@/lib/db/habits";
import { archiveHabit, loadHabitLogs, loadHabits, updateHabit } from "@/lib/habit-store";
import { habitStatus, type Habit, type HabitLog } from "@/lib/habits";
import { reporter } from "@/lib/log";
import { addDays } from "@/lib/progress";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

const TRAIL_DAYS = 28;

/** Habit detail: trail of the last weeks, streak, never-miss-twice state, edit and archive. */
export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => dayOf(Date.now()));

  useEffect(() => {
    (async () => {
      const db = await habitDb();
      setHabits(await loadHabits(db));
      setLogs(await loadHabitLogs(db));
    })().catch(reporter("habit-detail"));
  }, [id]);

  const habit = habits.find((h) => h.id === id);
  if (!habit) return <QScreen>{null}</QScreen>;
  const status = habitStatus(habit, logs, today);
  const done = new Set(logs.filter((l) => l.habitId === habit.id).map((l) => l.day));
  const trail = Array.from({ length: TRAIL_DAYS }, (_, i) => addDays(today, i - TRAIL_DAYS + 1));

  return (
    <QScreen>
      <Stack.Screen options={{ title: habit.name }} />
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title">{status.streak}-day streak</QText>
        <QText tone="muted">
          {status.recoveryPrompt ??
            (status.streak === 0
              ? "Start again with the Starter version."
              : "Never miss twice: one missed day is fine.")}
        </QText>
        <View
          accessible
          accessibilityLabel={`${done.size} days logged in the last ${TRAIL_DAYS} days`}
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}
        >
          {trail.map((d) => (
            <QText key={d}>{done.has(d) ? "●" : "·"}</QText>
          ))}
        </View>
      </QCard>
      <HabitForm
        initial={habit}
        others={habits.filter((h) => h.archivedAt === null && h.id !== habit.id)}
        submitLabel="Save"
        error={error}
        onSubmit={async (v) => {
          const r = await updateHabit(await habitDb(), habit.id, v, Date.now());
          if (r.ok) {
            await mirrorHabitGates();
            router.back();
          } else setError(r.error);
        }}
      />
      <QButton
        testID="habit-archive"
        label="Archive Habit"
        variant="ghost"
        onPress={async () => {
          await archiveHabit(await habitDb(), habit.id, Date.now());
          await mirrorHabitGates();
          router.back();
        }}
      />
    </QScreen>
  );
}

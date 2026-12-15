import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { HabitForm } from "@/components/habit-form";
import { MeasurementCard } from "@/components/measurement-card";
import { WorkoutCard } from "@/components/workout-card";
import { WeightCard } from "@/components/weight-card";
import { QButton, QCard, QChip, QScreen, QText } from "@/components/ui";
import { loadAreas, moveHabit } from "@/lib/area-store";
import type { Area } from "@/lib/areas";
import { mirrorHabitGates } from "@/lib/db/habit-gates";
import { habitDb } from "@/lib/db/habits";
import { mirrorSchedules } from "@/lib/db/schedules";
import { endWindDownHabit, windDownHabitId } from "@/lib/sleep-store";
import { archiveHabit, loadHabitLogs, loadHabits, updateHabit } from "@/lib/habit-store";
import { habitStatus, type Habit, type HabitLog } from "@/lib/habits";
import { reporter } from "@/lib/log";
import { canRemind, loadReminderIds } from "@/lib/reminders";
import { syncReminders, toggleReminder } from "@/lib/reminder-runtime";
import { addDays } from "@/lib/progress";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

const TRAIL_DAYS = 28;

/** Habit detail: trail of the last weeks, streak, never-miss-twice state, edit and archive. */
export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [remind, setRemind] = useState(false);
  const [remindNote, setRemindNote] = useState<string | null>(null);
  const [today] = useState(() => dayOf(Date.now()));

  useEffect(() => {
    (async () => {
      const db = await habitDb();
      setHabits(await loadHabits(db));
      setAreas(await loadAreas(db));
      setLogs(await loadHabitLogs(db));
      setRemind((await loadReminderIds(db)).has(id));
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
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="label">Area</QText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {areas.map((a) => (
            <QChip
              key={a.id}
              testID={`habit-area-${a.id}`}
              label={a.name}
              selected={a.id === habit.areaId}
              onPress={async () => {
                const db = await habitDb();
                await moveHabit(db, habit.id, a.id, Date.now());
                setHabits(await loadHabits(db));
              }}
            />
          ))}
        </View>
      </QCard>
      <MeasurementCard habitId={habit.id} />
      {habit.name === "Workout" ? <WorkoutCard habitId={habit.id} /> : null}
      {habit.name === "Meditate" ? (
        <QButton
          testID="habit-meditate"
          label="Start the meditation timer"
          variant="secondary"
          onPress={() => router.push("/meditate")}
        />
      ) : null}
      <WeightCard habitId={habit.id} />
      {canRemind(habit) ? (
        <QCard style={{ gap: spacing.sm }}>
          <QText variant="label">
            Reminder at {habit.cue.kind === "time" ? habit.cue.time : ""}
          </QText>
          <QButton
            testID="habit-reminder"
            label={remind ? "Reminder on: turn off" : "Remind me at the Cue time"}
            variant="secondary"
            onPress={async () => {
              const ok = await toggleReminder(habit.id, !remind);
              if (ok) setRemind(!remind);
              setRemindNote(ok ? null : "Notifications are off for this app in system settings.");
            }}
          />
          {remindNote ? <QText tone="muted">{remindNote}</QText> : null}
        </QCard>
      ) : null}
      <HabitForm
        initial={habit}
        others={habits.filter((h) => h.archivedAt === null && h.id !== habit.id)}
        submitLabel="Save"
        error={error}
        onSubmit={async (v) => {
          const r = await updateHabit(await habitDb(), habit.id, v, Date.now());
          if (r.ok) {
            await mirrorHabitGates();
            await syncReminders().catch(reporter("reminders"));
            router.back();
          } else setError(r.error);
        }}
      />
      <QButton
        testID="habit-archive"
        label="Archive Habit"
        variant="ghost"
        onPress={async () => {
          const db = await habitDb();
          // Ending the Wind down Habit also removes the digital-sunset Schedules it created.
          if ((await windDownHabitId(db)) === habit.id) {
            await endWindDownHabit(db, Date.now(), mirrorSchedules);
          } else await archiveHabit(db, habit.id, Date.now());
          await mirrorHabitGates();
          await syncReminders().catch(reporter("reminders"));
          router.back();
        }}
      />
    </QScreen>
  );
}

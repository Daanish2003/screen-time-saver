import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QText } from "@/components/ui";
import {
  WORKOUT_TYPES,
  loadWorkoutTypes,
  logWorkout,
  type WorkoutType,
} from "@/lib/body-mind-extras";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

/** Log today's workout minutes with a type chip (walk, run, strength, other). */
export function WorkoutCard({ habitId }: { habitId: string }) {
  const [type, setType] = useState<WorkoutType>("walk");
  const [minutes, setMinutes] = useState("");
  const [types, setTypes] = useState<Record<string, WorkoutType>>({});
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => dayOf(Date.now()));

  const reload = useCallback(async () => {
    setTypes(await loadWorkoutTypes(await habitDb(), habitId));
  }, [habitId]);
  useEffect(() => {
    Promise.resolve().then(reload).catch(reporter("workout"));
  }, [reload]);

  const save = async () => {
    const n = Number(minutes.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) return setError("Enter the minutes.");
    setError(null);
    await logWorkout(await habitDb(), habitId, n, type, today, Date.now());
    setMinutes("");
    await reload();
  };

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">Workout</QText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {WORKOUT_TYPES.map((t) => (
          <QChip
            key={t}
            testID={`workout-type-${t}`}
            label={t}
            selected={t === type}
            onPress={() => setType(t)}
          />
        ))}
      </View>
      <QInput
        testID="workout-minutes"
        keyboardType="decimal-pad"
        placeholder="Minutes"
        value={minutes}
        onChangeText={setMinutes}
      />
      {error ? <QText tone="danger">{error}</QText> : null}
      <QButton
        testID="workout-log"
        label="Log workout"
        onPress={() => save().catch(reporter("workout"))}
      />
      {types[today] ? <QText tone="muted">Today: {types[today]}</QText> : null}
    </QCard>
  );
}

import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { BreathingStepView } from "@/components/breathing-step";
import { QButton, QCard, QChip, QScreen, QText } from "@/components/ui";
import { MEDITATION_MINUTES, logMeditation } from "@/lib/body-mind-extras";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";
import { View } from "react-native";

/** Meditation timer: 1, 3, 5 or 10 minutes of the breathing guide; the minutes log a Measurement. */
export default function Meditate() {
  const router = useRouter();
  const [minutes, setMinutes] = useState<number>(3);
  const [running, setRunning] = useState(false);
  const [logged, setLogged] = useState(false);

  const onDone = useCallback(() => {
    habitDb()
      .then((db) => logMeditation(db, minutes, Date.now()))
      .then(() => setLogged(true))
      .catch(reporter("meditate"));
  }, [minutes]);

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Meditate" }} />
      {!running ? (
        <QCard style={{ gap: spacing.sm }}>
          <QText variant="label">How long?</QText>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {MEDITATION_MINUTES.map((m) => (
              <QChip
                key={m}
                testID={`meditate-${m}`}
                label={`${m} min`}
                selected={m === minutes}
                onPress={() => setMinutes(m)}
              />
            ))}
          </View>
          <QButton testID="meditate-start" label="Begin" onPress={() => setRunning(true)} />
        </QCard>
      ) : (
        <>
          <BreathingStepView seconds={minutes * 60} onDone={onDone} />
          {logged ? (
            <QCard style={{ gap: spacing.sm }}>
              <QText>{minutes} minutes logged.</QText>
              <QButton label="Done" onPress={() => router.back()} />
            </QCard>
          ) : (
            <QButton label="Stop without logging" variant="ghost" onPress={() => router.back()} />
          )}
        </>
      )}
    </QScreen>
  );
}

import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QScreen, QText } from "@/components/ui";
import { drainPausePeriods, recordPauseStart } from "@/lib/db/schedules";
import { reporter } from "@/lib/log";
import { parsePause, type PauseState } from "@/lib/schedules";
import { spacing } from "@/theme";

import Blocker from "../modules/blocker";

/** Pause mode: the one place to pause or resume blocking. Reached from the Blocker tab status row. */
export default function Pause() {
  const [pause, setPause] = useState<PauseState | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const poll = useCallback(() => {
    setPause(parsePause(Blocker.getPause()));
    drainPausePeriods().catch(reporter("pause"));
  }, []);
  useFocusEffect(poll);

  const start = async (untilMillis: number | null) => {
    const ok = Blocker.startPause(untilMillis);
    setNote(ok ? null : "Pause is not available during a Focus Session or Beast Mode.");
    const started = parsePause(Blocker.getPause());
    if (ok && started) await recordPauseStart(started.startMillis).catch(reporter("pause"));
    poll();
  };
  const end = async () => {
    Blocker.endPause();
    poll();
    await drainPausePeriods().catch(reporter("pause"));
  };

  return (
    <QScreen pushed>
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Pause mode
        </QText>
        {pause ? (
          <>
            <QText testID="pause-status">
              Paused since {new Date(pause.startMillis).toLocaleString()}
              {pause.untilMillis ? `, until ${new Date(pause.untilMillis).toLocaleString()}` : ""}.
              Blocks, Limits, Schedules and Nudges are off.
            </QText>
            <QButton testID="pause-off" label="Resume blocking" onPress={end} />
          </>
        ) : (
          <>
            <QText testID="pause-status" tone="muted">
              Off. Pause suspends blocks, Limits, Schedules and Nudges, and freezes your Streak.
            </QText>
            <View style={{ gap: spacing.sm }}>
              <QButton
                testID="pause-day"
                label="Pause for a day"
                variant="secondary"
                onPress={() => start(Date.now() + 86_400_000)}
              />
              <QButton
                testID="pause-on"
                label="Pause until I resume"
                variant="secondary"
                onPress={() => start(null)}
              />
            </View>
            {note ? <QText tone="danger">{note}</QText> : null}
          </>
        )}
      </QCard>
    </QScreen>
  );
}

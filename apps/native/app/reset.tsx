import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { QButton, QCard, QProgressBar, QScreen, QText } from "@/components/ui";
import { currentProgram, endResetProgram, markResetDay } from "@/lib/db/reset";
import { reporter } from "@/lib/log";
import { RESET_COPY, programState, urgeHref, type ResetDay, type ResetProgram } from "@/lib/reset";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

/** Program day: day count, today's result, one-tap Log an urge. */
export default function ResetDayScreen() {
  const router = useRouter();
  const [cur, setCur] = useState<
    { program: ResetProgram; days: ResetDay[]; today: string } | null | undefined
  >();
  const [finished, setFinished] = useState(false);

  const load = useCallback(() => {
    currentProgram()
      .then((c) => setCur(c && { ...c, today: dayOf(Date.now()) }))
      .catch(reporter("reset"));
  }, []);
  useFocusEffect(load);

  if (cur === undefined) return <QScreen />;
  if (cur === null) {
    return (
      <QScreen>
        <Stack.Screen options={{ title: "Reset" }} />
        <QCard style={{ gap: spacing.md }}>
          <QText variant="title">{finished ? RESET_COPY.completed : "No Reset running"}</QText>
          <QButton label="Start a Reset" onPress={() => router.push("/reset-start")} />
        </QCard>
      </QScreen>
    );
  }

  const { program, days, today } = cur;
  const s = programState(program, days, today);
  const mark = (r: "held" | "slipped") =>
    markResetDay(program, r)
      .then(() => {
        if (s.dayNumber === program.length) setFinished(true);
        load();
      })
      .catch(reporter("reset-mark"));

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Reset" }} />
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Day {s.dayNumber} of {s.length}
        </QText>
        <QProgressBar
          fraction={(s.held + s.slipped) / s.length}
          label={`${s.held + s.slipped} of ${s.length} days marked`}
        />
        <QText tone="muted">
          {s.held} held, {s.slipped} slipped
        </QText>
        {program.replacement ? (
          <QText>When I feel the urge I will {program.replacement}</QText>
        ) : null}
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title">Today</QText>
        {s.todayResult === null ? (
          <>
            <QButton label="I held today" onPress={() => mark("held")} />
            <QButton label="I slipped today" variant="secondary" onPress={() => mark("slipped")} />
          </>
        ) : (
          <QText testID="reset-today">
            {s.todayResult === "held" ? "Held today." : RESET_COPY.slipped}
          </QText>
        )}
      </QCard>

      <QButton label="Log an urge" variant="secondary" onPress={() => router.push(urgeHref())} />
      <QButton
        label="End this Reset"
        variant="ghost"
        onPress={() => endResetProgram(program.id).then(load).catch(reporter("reset-end"))}
      />
    </QScreen>
  );
}

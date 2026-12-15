import { useEffect, useState } from "react";
import { View } from "react-native";

import { Companion, QText } from "@/components/ui";
import { BreathingStep } from "@/lib/reset";
import { spacing } from "@/theme";

/**
 * The breathing step of the Urge log: Mo breathes in and out for [seconds] (the same four-second
 * phases as the block screen), then [onDone] fires once.
 */
export function BreathingStepView({
  seconds = 20,
  onDone,
}: {
  seconds?: number;
  onDone: () => void;
}) {
  const [step] = useState(() => new BreathingStep(seconds));
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - t0), 250);
    return () => clearInterval(id);
  }, []);

  const done = step.isDone(elapsed);
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);

  return (
    <View testID="breathing-step" style={{ alignItems: "center", gap: spacing.md }}>
      <Companion state="breathing" size={140} />
      <QText variant="title" accessibilityLiveRegion="polite">
        {step.instruction(elapsed)}
      </QText>
      {done ? null : <QText tone="muted">{step.secondsLeft(elapsed)}s</QText>}
    </View>
  );
}

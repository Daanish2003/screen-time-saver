import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { QButton, QCard, QText } from "@/components/ui";
import { currentProgram } from "@/lib/db/reset";
import { reporter } from "@/lib/log";
import { programState } from "@/lib/reset";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

/** Today screen entry to the Reset program: status when one runs, otherwise a way to start. */
export function ResetCard() {
  const router = useRouter();
  const [label, setLabel] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      currentProgram()
        .then((c) => {
          if (!c) return setLabel(null);
          const s = programState(c.program, c.days, dayOf(Date.now()));
          setLabel(`Day ${s.dayNumber} of ${s.length}`);
        })
        .catch(reporter("reset-card"));
    }, []),
  );

  return (
    <QCard testID="home-reset" style={{ gap: spacing.md }}>
      <QText variant="title" accessibilityRole="header">
        Reset
      </QText>
      {label ? <QText>{label}</QText> : <QText tone="muted">No Reset running.</QText>}
      <QButton
        label={label ? "Open Reset" : "Start a Reset"}
        variant="secondary"
        onPress={() => router.push(label ? "/reset" : "/reset-start")}
      />
    </QCard>
  );
}

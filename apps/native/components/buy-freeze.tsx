import { useState } from "react";

import { QButton, QCard, QText } from "@/components/ui";
import { buyStreakFreeze } from "@/lib/db/freeze";
import { FREEZE_COST, MAX_FREEZES } from "@/lib/freeze";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

/** Buy a Streak freeze token with Points. `held` is the tokens owned; `onBought` refreshes progress. */
export function BuyFreeze({
  points,
  held,
  onBought,
}: {
  points: number;
  held: number;
  onBought: () => void;
}) {
  const [message, setMessage] = useState("");
  const disabled = points < FREEZE_COST || held >= MAX_FREEZES;
  const buy = async () => {
    const res = await buyStreakFreeze().catch((e) => {
      reporter("buy-freeze")(e);
      return null;
    });
    if (!res) return setMessage("Could not buy a freeze");
    if (res.ok) {
      setMessage("Streak freeze bought");
      onBought();
    } else {
      setMessage(
        res.error === "AT_CAP" ? `You can hold ${MAX_FREEZES} freezes` : "Not enough Points",
      );
    }
  };
  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="title" accessibilityRole="header">
        Streak freeze
      </QText>
      <QText testID="freeze-held" tone="muted">
        {held} held. A freeze covers one missed day so your Streak survives.
      </QText>
      <QButton
        testID="buy-freeze"
        variant="secondary"
        label={`Buy for ${FREEZE_COST} Points`}
        accessibilityLabel={`Buy a streak freeze for ${FREEZE_COST} Points`}
        disabled={disabled}
        onPress={buy}
      />
      {message ? <QText tone="muted">{message}</QText> : null}
    </QCard>
  );
}

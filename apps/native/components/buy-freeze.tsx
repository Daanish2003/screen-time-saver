import { reporter } from "@/lib/log";
import { Card } from "heroui-native";
import { useState } from "react";
import { Pressable, Text } from "react-native";

import { buyStreakFreeze } from "@/lib/db/freeze";
import { FREEZE_COST, MAX_FREEZES } from "@/lib/freeze";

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
    <Card variant="secondary" className="p-4 gap-2 mb-4">
      <Card.Title>Streak freeze</Card.Title>
      <Text testID="freeze-held" className="text-muted">
        {held} held. A freeze covers one missed day so your Streak survives.
      </Text>
      <Pressable
        testID="buy-freeze"
        onPress={buy}
        disabled={disabled}
        accessibilityLabel={`Buy a streak freeze for ${FREEZE_COST} Points`}
        className={`px-3 py-2 rounded-lg bg-surface ${disabled ? "opacity-40" : ""}`}
      >
        <Text className="text-foreground">Buy for {FREEZE_COST} Points</Text>
      </Pressable>
      {message ? <Text className="text-muted">{message}</Text> : null}
    </Card>
  );
}

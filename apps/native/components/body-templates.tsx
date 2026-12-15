import { useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QText } from "@/components/ui";
import { addBodyHabit } from "@/lib/body-store";
import { BODY_TEMPLATES } from "@/lib/body-templates";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { NOT_A_MEDICAL_DEVICE, type WeightUnit } from "@/lib/weight";
import { spacing } from "@/theme";

/** Body Habit templates: weekly weigh-in and waist, and eating Habits. No calorie counting. */
export function BodyTemplates({ onAdded }: { onAdded: () => void }) {
  const [unit, setUnit] = useState<WeightUnit>("kg");
  const [error, setError] = useState<string | null>(null);

  const add = async (id: string) => {
    const r = await addBodyHabit(await habitDb(), id, Date.now(), unit);
    if (r.ok) {
      setError(null);
      onAdded();
    } else setError(r.error);
  };

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">Body templates</QText>
      <QText tone="muted">{NOT_A_MEDICAL_DEVICE}</QText>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {(["kg", "lb"] as const).map((u) => (
          <QChip key={u} label={u} selected={u === unit} onPress={() => setUnit(u)} />
        ))}
      </View>
      {BODY_TEMPLATES.map((t) => (
        <QButton
          key={t.id}
          testID={`body-template-${t.id}`}
          label={t.name}
          variant="secondary"
          onPress={() => add(t.id).catch(reporter("body-templates"))}
        />
      ))}
      {error ? <QText tone="muted">{error}</QText> : null}
    </QCard>
  );
}

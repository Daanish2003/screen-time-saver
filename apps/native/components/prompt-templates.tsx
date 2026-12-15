import { useState } from "react";

import { QButton, QCard, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import {
  COMMUNICATION_TEMPLATES,
  REFLECTION_TEMPLATES,
  addPromptHabit,
} from "@/lib/prompt-set-store";
import { spacing } from "@/theme";

/** Habit templates that carry a prompt set: communication practice, gratitude, evening review. */
export function PromptTemplates({ onAdded }: { onAdded: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const add = async (id: string) => {
    const r = await addPromptHabit(await habitDb(), id, Date.now());
    if (r.ok) {
      setError(null);
      onAdded();
    } else setError(r.error);
  };
  const group = (title: string, items: { id: string; name: string }[]) => (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">{title}</QText>
      {items.map((t) => (
        <QButton
          key={t.id}
          testID={`prompt-template-${t.id}`}
          label={t.name}
          variant="secondary"
          onPress={() => add(t.id).catch(reporter("prompt-templates"))}
        />
      ))}
    </QCard>
  );
  return (
    <>
      {group("Communication practice", COMMUNICATION_TEMPLATES)}
      {group("Reflection", REFLECTION_TEMPLATES)}
      {error ? <QText tone="muted">{error}</QText> : null}
    </>
  );
}

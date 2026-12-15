import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QText } from "@/components/ui";
import {
  CPM_TEMPLATES,
  MAX_REACH_OUT_NAMES,
  MONEY_COPY,
  addCraftPeopleMoneyHabit,
  addReachOutName,
  loadReachOutNames,
  removeReachOutName,
  suggestReachOut,
  type ReachOutName,
} from "@/lib/craft-people-money";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

/** Craft, People and Money Habit templates, plus the Reach out names and its rotating suggestion. */
export function CpmTemplates({ onAdded }: { onAdded: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [names, setNames] = useState<ReachOutName[]>([]);
  const [draft, setDraft] = useState("");
  const [cursor, setCursor] = useState(Math.floor(Date.now() / 86400000));

  const reload = useCallback(
    () => habitDb().then(loadReachOutNames).then(setNames).catch(reporter("cpm-templates")),
    [],
  );
  useEffect(() => void reload(), [reload]);

  const add = async (id: (typeof CPM_TEMPLATES)[number]["id"]) => {
    const r = await addCraftPeopleMoneyHabit(await habitDb(), id, Date.now());
    if (r.ok) onAdded();
    else setError(r.error);
  };

  const addName = async () => {
    const r = await addReachOutName(await habitDb(), draft, Date.now());
    if (r.ok) {
      setDraft("");
      setError(null);
      await reload();
    } else setError(r.error);
  };

  const suggestion = suggestReachOut(names, cursor);
  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">Craft, People and Money templates</QText>
      <QText tone="muted">{MONEY_COPY}</QText>
      {CPM_TEMPLATES.map((t) => (
        <QButton
          key={t.id}
          testID={`cpm-template-${t.id}`}
          label={t.name}
          variant="secondary"
          onPress={() => add(t.id).catch(reporter("cpm-templates"))}
        />
      ))}
      <QText variant="label">Reach out names (up to {MAX_REACH_OUT_NAMES})</QText>
      <QText tone="muted">Type the names yourself. Stillquest never reads your contacts.</QText>
      {suggestion ? (
        <View style={{ gap: spacing.xs }}>
          <QText testID="reach-out-suggestion">Today: reach out to {suggestion}</QText>
          <QButton label="Another name" variant="ghost" onPress={() => setCursor((c) => c + 1)} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {names.map((n) => (
          <QChip
            key={n.id}
            label={`${n.name} (remove)`}
            selected={false}
            onPress={() =>
              habitDb()
                .then((d) => removeReachOutName(d, n.id))
                .then(reload)
                .catch(reporter("cpm-templates"))
            }
          />
        ))}
      </View>
      <QInput testID="reach-out-input" value={draft} onChangeText={setDraft} placeholder="Name" />
      <QButton
        testID="reach-out-add"
        label="Add name"
        variant="secondary"
        onPress={() => addName().catch(reporter("cpm-templates"))}
      />
      {error ? <QText tone="muted">{error}</QText> : null}
    </QCard>
  );
}

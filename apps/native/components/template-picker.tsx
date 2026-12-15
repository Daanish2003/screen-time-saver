import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QText } from "@/components/ui";
import { addBodyHabit } from "@/lib/body-store";
import {
  MAX_REACH_OUT_NAMES,
  addCraftPeopleMoneyHabit,
  addReachOutName,
  loadReachOutNames,
  removeReachOutName,
  suggestReachOut,
  type ReachOutName,
} from "@/lib/craft-people-money";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { addPromptHabit } from "@/lib/prompt-set-store";
import { cardsForGroup, type CpmTemplate, type TemplateAdder } from "@/lib/template-registry";
import type { WeightUnit } from "@/lib/weight";
import { spacing } from "@/theme";

type AddResult = { ok: true } | { ok: false; error: string };

const ADDERS: Record<TemplateAdder, (id: string, unit: WeightUnit) => Promise<AddResult>> = {
  body: async (id, unit) => addBodyHabit(await habitDb(), id, Date.now(), unit),
  cpm: async (id) => addCraftPeopleMoneyHabit(await habitDb(), id as CpmTemplate["id"], Date.now()),
  prompt: async (id) => addPromptHabit(await habitDb(), id, Date.now()),
};

/** Weight unit chips (Body): the weigh-in template takes the owner's unit. */
function UnitChips({ unit, onChange }: { unit: WeightUnit; onChange: (u: WeightUnit) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      {(["kg", "lb"] as const).map((u) => (
        <QChip key={u} label={u} selected={u === unit} onPress={() => onChange(u)} />
      ))}
    </View>
  );
}

/** Up to ten typed Reach out names and its rotating suggestion; never reads contacts. */
function ReachOutNames({ onError }: { onError: (message: string | null) => void }) {
  const [names, setNames] = useState<ReachOutName[]>([]);
  const [draft, setDraft] = useState("");
  const [cursor, setCursor] = useState(() => Math.floor(Date.now() / 86400000));

  const reload = useCallback(
    () => habitDb().then(loadReachOutNames).then(setNames).catch(reporter("template-picker")),
    [],
  );
  useEffect(() => void reload(), [reload]);

  const addName = async () => {
    const r = await addReachOutName(await habitDb(), draft, Date.now());
    if (r.ok) {
      setDraft("");
      onError(null);
      await reload();
    } else onError(r.error);
  };

  const suggestion = suggestReachOut(names, cursor);
  return (
    <>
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
                .catch(reporter("template-picker"))
            }
          />
        ))}
      </View>
      <QInput testID="reach-out-input" value={draft} onChangeText={setDraft} placeholder="Name" />
      <QButton
        testID="reach-out-add"
        label="Add name"
        variant="secondary"
        onPress={() => addName().catch(reporter("template-picker"))}
      />
    </>
  );
}

/**
 * One template picker for every Area: it renders the registry cards of a [group] (see
 * lib/template-registry) as a single card, with that card's note, extras and one button per
 * template. Adding a template is a registry edit, not a component change.
 */
export function TemplatePicker({ group, onAdded }: { group: string; onAdded: () => void }) {
  const cards = cardsForGroup(group);
  const [unit, setUnit] = useState<WeightUnit>("kg");
  const [error, setError] = useState<string | null>(null);
  if (cards.length === 0) return null;

  const add = async (adder: TemplateAdder, id: string) => {
    const r = await ADDERS[adder](id, unit);
    if (r.ok) {
      setError(null);
      onAdded();
    } else setError(r.error);
  };

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">{cards[0].title}</QText>
      {cards.map((c) =>
        c.note ? (
          <QText key={`${c.items[0]?.id}-note`} tone="muted">
            {c.note}
          </QText>
        ) : null,
      )}
      {cards.some((c) => c.extras?.includes("weight-unit")) ? (
        <UnitChips unit={unit} onChange={setUnit} />
      ) : null}
      {cards.flatMap((c) =>
        c.items.map((t) => (
          <QButton
            key={t.id}
            testID={`${c.testIdPrefix}${t.id}`}
            label={t.name}
            variant="secondary"
            onPress={() => add(c.adder, t.id).catch(reporter("template-picker"))}
          />
        )),
      )}
      {cards.some((c) => c.extras?.includes("reach-out")) ? (
        <ReachOutNames onError={setError} />
      ) : null}
      {error ? <QText tone="muted">{error}</QText> : null}
    </QCard>
  );
}

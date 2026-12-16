import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { loadAreas } from "@/lib/area-store";
import {
  AREA_TEMPLATES,
  AREAS_SETUP_KEY,
  completeAreaOnboarding,
  CUSTOM_AREA_TEMPLATE,
  MAX_ONBOARDING_AREAS,
  pickNote,
  type HabitTemplate,
} from "@/lib/area-onboarding";
import { forArea, type Area } from "@/lib/areas";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

import Blocker from "../modules/blocker";

interface Draft {
  template: HabitTemplate;
  identityLine: string;
}

/** First run: what do you want to improve? One to three Areas, one editable template each. */
export default function OnboardingAreas() {
  const router = useRouter();
  const [areas, setAreas] = useState<Area[]>([]);
  const [identity, setIdentity] = useState("I am someone who ");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    habitDb()
      .then(loadAreas)
      .then((a) => setAreas(a.filter((x) => !x.hidden)))
      .catch(reporter("onboarding-areas"));
  }, []);

  const templatesFor = (id: string) => forArea(AREA_TEMPLATES, id) ?? [CUSTOM_AREA_TEMPLATE];
  const picked = Object.keys(drafts);

  const toggle = (id: string) =>
    setDrafts((d) => {
      if (id in d) {
        const { [id]: _removed, ...rest } = d;
        return rest;
      }
      if (Object.keys(d).length >= MAX_ONBOARDING_AREAS) return d;
      return {
        ...d,
        [id]: { template: templatesFor(id)[0], identityLine: "" },
      };
    });

  const patch = (id: string, change: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...change } }));

  const start = async () => {
    const r = await completeAreaOnboarding(
      await habitDb(),
      {
        identity,
        picks: picked.map((areaId) => ({
          areaId,
          template: drafts[areaId].template,
          identityLine: drafts[areaId].identityLine,
        })),
      },
      Date.now(),
    );
    if (!r.ok) return setError(r.error);
    Blocker.setItem(AREAS_SETUP_KEY, "1");
    // Blocker setup is offered after the Areas, never before.
    router.replace("/onboarding");
  };

  return (
    <QScreen title="What do you want to improve?">
      <Stack.Screen options={{ headerShown: false }} />
      <QText tone="muted">
        Pick up to {MAX_ONBOARDING_AREAS} Areas. You start with one small Habit in each; edit it
        however you like.
      </QText>
      <QText variant="label">Who do you want to become?</QText>
      <QInput testID="identity-input" value={identity} onChangeText={setIdentity} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {areas.map((a) => (
          <QChip
            key={a.id}
            testID={`pick-${a.id}`}
            label={a.name}
            selected={a.id in drafts}
            onPress={() => toggle(a.id)}
          />
        ))}
      </View>
      {picked.map((id) => {
        const d = drafts[id];
        const name = areas.find((a) => a.id === id)?.name ?? id;
        return (
          <QCard key={id} style={{ gap: spacing.sm }}>
            <QText variant="label" accessibilityRole="header">
              {name}
            </QText>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: spacing.sm,
              }}
            >
              {templatesFor(id).map((t) => (
                <QChip
                  key={t.name}
                  label={t.name}
                  selected={d.template.name === t.name}
                  onPress={() => patch(id, { template: t })}
                />
              ))}
            </View>
            {pickNote(id) ? <QText tone="muted">{pickNote(id)}</QText> : null}
            <QInput
              placeholder="Habit name"
              value={d.template.name}
              onChangeText={(name) => patch(id, { template: { ...d.template, name } })}
            />
            <QInput
              placeholder="Starter version (2 minutes)"
              value={d.template.starter}
              onChangeText={(starter) => patch(id, { template: { ...d.template, starter } })}
            />
            <QInput
              placeholder="Full version"
              value={d.template.full}
              onChangeText={(full) => patch(id, { template: { ...d.template, full } })}
            />
            <QInput
              placeholder="Optional: I am someone who... (this Area)"
              value={d.identityLine}
              onChangeText={(identityLine) => patch(id, { identityLine })}
            />
          </QCard>
        );
      })}
      {error ? <QText tone="muted">{error}</QText> : null}
      <QButton
        testID="areas-start"
        label="Start"
        disabled={picked.length === 0}
        onPress={() => start().catch(reporter("onboarding-areas"))}
      />
    </QScreen>
  );
}

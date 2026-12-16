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
  pickNote,
  type HabitTemplate,
} from "@/lib/area-onboarding";
import { forArea, type Area } from "@/lib/areas";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

import Blocker from "../modules/blocker";

/** First run: what do you want to improve? One Area, one ready-made Habit, one tap to start. */
export default function OnboardingAreas() {
  const router = useRouter();
  const [areas, setAreas] = useState<Area[]>([]);
  const [areaId, setAreaId] = useState<string | null>(null);
  const [template, setTemplate] = useState<HabitTemplate | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    habitDb()
      .then(loadAreas)
      .then((a) => setAreas(a.filter((x) => !x.hidden)))
      .catch(reporter("onboarding-areas"));
  }, []);

  const templatesFor = (id: string) => forArea(AREA_TEMPLATES, id) ?? [CUSTOM_AREA_TEMPLATE];

  const choose = (id: string) => {
    setAreaId(id);
    setTemplate(templatesFor(id)[0]);
    setEditing(false);
    setError(null);
  };

  const start = async () => {
    if (!areaId || !template) return;
    const r = await completeAreaOnboarding(
      await habitDb(),
      { identity: "", picks: [{ areaId, template }] },
      Date.now(),
    );
    if (!r.ok) return setError(r.error);
    Blocker.setItem(AREAS_SETUP_KEY, "1");
    // Blocking is offered later, from the "Set up blocking" card; the first Habit is the first win.
    router.replace("/");
  };

  return (
    <QScreen title="What do you want to improve?">
      <Stack.Screen options={{ headerShown: false }} />
      <QText tone="muted">Pick one. You can add more later.</QText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {areas.map((a) => (
          <QChip
            key={a.id}
            testID={`pick-${a.id}`}
            label={a.name}
            selected={a.id === areaId}
            onPress={() => choose(a.id)}
          />
        ))}
      </View>
      {areaId && template ? (
        <QCard variant="hero" style={{ gap: spacing.md }}>
          <QText variant="label">Your first Habit</QText>
          <QText variant="title" accessibilityRole="header">
            {template.name}
          </QText>
          <QText>
            Start small: {template.starter}. Later: {template.full}.
          </QText>
          {pickNote(areaId) ? <QText tone="muted">{pickNote(areaId)}</QText> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {templatesFor(areaId).map((t) => (
              <QChip
                key={t.name}
                label={t.name}
                selected={template.name === t.name}
                onPress={() => setTemplate(t)}
              />
            ))}
          </View>
          {editing ? (
            <>
              <QInput
                placeholder="Habit name"
                value={template.name}
                onChangeText={(name) => setTemplate({ ...template, name })}
              />
              <QInput
                placeholder="Starter version (2 minutes)"
                value={template.starter}
                onChangeText={(starter) => setTemplate({ ...template, starter })}
              />
              <QInput
                placeholder="Full version"
                value={template.full}
                onChangeText={(full) => setTemplate({ ...template, full })}
              />
            </>
          ) : (
            <QButton
              testID="areas-edit"
              label="Change the wording"
              variant="ghost"
              onPress={() => setEditing(true)}
            />
          )}
          {error ? <QText tone="muted">{error}</QText> : null}
          <QButton
            testID="areas-start"
            label="Add this Habit"
            variant="primary"
            size="lg"
            onPress={() => start().catch(reporter("onboarding-areas"))}
          />
        </QCard>
      ) : null}
    </QScreen>
  );
}

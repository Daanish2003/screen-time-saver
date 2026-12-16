import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { HabitForm } from "@/components/habit-form";
import { TemplatePicker } from "@/components/template-picker";
import { QButton, QInput, QScreen, QText } from "@/components/ui";
import { loadAreas } from "@/lib/area-store";
import type { Area } from "@/lib/areas";
import { habitDb } from "@/lib/db/habits";
import { createHabit, getIdentity, loadHabits, setIdentity } from "@/lib/habit-store";
import type { Habit } from "@/lib/habits";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

/** New Habit flow: Identity (first time only), then name, Cue, Starter version and reward. */
export default function NewHabit() {
  const router = useRouter();
  const [identity, setIdentityText] = useState<string | null>(null);
  const [draft, setDraft] = useState("I am someone who ");
  const [others, setOthers] = useState<Habit[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const db = await habitDb();
      setIdentityText((await getIdentity(db))?.text ?? "");
      setAreas((await loadAreas(db)).filter((a) => !a.hidden));
      setOthers((await loadHabits(db)).filter((h) => h.archivedAt === null));
    })().catch(reporter("habit-new"));
  }, []);

  if (identity === null) return <QScreen>{null}</QScreen>;

  return (
    <QScreen>
      <Stack.Screen options={{ title: "New Habit" }} />
      {identity === "" ? (
        <>
          <QText variant="title" accessibilityRole="header">
            Who do you want to become?
          </QText>
          <QInput testID="identity-input" value={draft} onChangeText={setDraft} />
          {error ? <QText>{error}</QText> : null}
          <QButton
            label="Continue"
            style={{ marginTop: spacing.md }}
            onPress={async () => {
              if (draft.trim().length < 8) return setError("Write who you want to become.");
              await setIdentity(await habitDb(), draft, Date.now());
              setIdentityText(draft.trim());
              setError(null);
            }}
          />
        </>
      ) : (
        <>
          <QText tone="muted">{identity}</QText>
          <TemplatePicker group="body" onAdded={() => router.back()} />
          <TemplatePicker group="cpm" onAdded={() => router.back()} />
          <QButton
            testID="meditate-open"
            label="Meditation timer"
            variant="secondary"
            onPress={() => router.push("/meditate")}
          />
          <TemplatePicker group="communication" onAdded={() => router.back()} />
          <TemplatePicker group="reflection" onAdded={() => router.back()} />
          <HabitForm
            others={others}
            areas={areas}
            submitLabel="Create Habit"
            error={error}
            onSubmit={async (v) => {
              const r = await createHabit(await habitDb(), v, Date.now());
              if (r.ok) router.back();
              else setError(r.error);
            }}
          />
        </>
      )}
    </QScreen>
  );
}

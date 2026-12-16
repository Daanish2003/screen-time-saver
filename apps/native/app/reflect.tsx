import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { QButton, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { logHabit } from "@/lib/habit-store";
import { reporter } from "@/lib/log";
import { PROMPT_SETS, loadPromptSetMap, saveReflection } from "@/lib/prompt-set-store";
import { spacing } from "@/theme";

/** A Habit's prompt set: about 30 seconds, always skippable. Saves a tagged Journal reflection. */
export default function Reflect() {
  const router = useRouter();
  const { habitId } = useLocalSearchParams<{ habitId: string }>();
  const [setId, setSetId] = useState<string | null>(null);
  const [answers, setAnswers] = useState(["", "", ""]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => setSetId((await loadPromptSetMap(await habitDb()))[habitId] ?? ""))().catch(
      reporter("reflect"),
    );
  }, [habitId]);

  const set = setId ? PROMPT_SETS[setId] : null;
  if (!set) return <QScreen>{null}</QScreen>;

  return (
    <QScreen>
      <Stack.Screen options={{ title: set.title }} />
      {set.prompts.map((p, i) => (
        <QInput
          key={p.label}
          testID={`reflect-${i}`}
          accessibilityLabel={p.label}
          placeholder={p.label}
          multiline
          value={answers[i]}
          onChangeText={(t) => setAnswers((a) => a.map((x, j) => (j === i ? t : x)))}
        />
      ))}
      {error ? <QText>{error}</QText> : null}
      <QButton
        testID="reflect-save"
        label="Save"
        style={{ marginTop: spacing.md }}
        onPress={async () => {
          const r = await saveReflection(await habitDb(), { habitId, answers }, Date.now());
          if (r.ok) router.back();
          else setError(r.error);
        }}
      />
      <QButton
        testID="reflect-skip"
        label={set.logsHabit ? "Just mark it done" : "Skip"}
        variant="ghost"
        onPress={async () => {
          if (set.logsHabit) await logHabit(await habitDb(), habitId, "starter", Date.now());
          router.back();
        }}
      />
    </QScreen>
  );
}

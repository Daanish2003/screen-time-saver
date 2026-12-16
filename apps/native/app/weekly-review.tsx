import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { weekJournalSummary, type WeekJournalSummary } from "@/lib/prompt-set-store";
import { dayOf } from "@/lib/usage";
import {
  getReview,
  saveReview,
  summarizeWeek,
  weekExtras,
  type WeekExtras,
  weekStartOf,
  type ReviewChoice,
  type WeekHabitSummary,
} from "@/lib/weekly-review";
import { spacing } from "@/theme";

const CHOICES: { value: ReviewChoice; label: string }[] = [
  { value: "keep", label: "Keep" },
  { value: "shrink", label: "Shrink to Starter" },
  { value: "grow", label: "Grow" },
];

/** Weekly review: per Habit kept or missed, keep / shrink / grow, and a "what to change" note. */
export default function WeeklyReview() {
  const router = useRouter();
  const [weekStart] = useState(() => weekStartOf(dayOf(Date.now())));
  const [rows, setRows] = useState<WeekHabitSummary[]>([]);
  const [choices, setChoices] = useState<Record<string, ReviewChoice>>({});
  const [note, setNote] = useState("");
  const [journal, setJournal] = useState<WeekJournalSummary | null>(null);
  const [extras, setExtras] = useState<WeekExtras | null>(null);

  useEffect(() => {
    (async () => {
      const db = await habitDb();
      const summary = await summarizeWeek(db, weekStart);
      const saved = await getReview(db, weekStart);
      setRows(summary);
      setChoices(
        saved?.choices ??
          Object.fromEntries(summary.map((r) => [r.habitId, "keep" as ReviewChoice])),
      );
      setNote(saved?.note ?? "");
      setJournal(await weekJournalSummary(db, weekStart));
      setExtras(await weekExtras(db, weekStart));
    })().catch(reporter("weekly-review"));
  }, [weekStart]);

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Weekly review" }} />
      {rows.length === 0 ? <QText tone="muted">No Habits to review yet.</QText> : null}
      {rows.map((r) => (
        <QCard key={r.habitId} style={{ gap: spacing.sm }}>
          <QText variant="title">{r.name}</QText>
          <QText tone="muted">
            {r.done} of {r.scheduled} days done, {r.missed} missed.
          </QText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {CHOICES.map((c) => (
              <QChip
                key={c.value}
                label={c.label}
                selected={choices[r.habitId] === c.value}
                onPress={() => setChoices((cur) => ({ ...cur, [r.habitId]: c.value }))}
              />
            ))}
          </View>
          {choices[r.habitId] === "shrink" ? (
            <QText testID={`shrink-hint-${r.habitId}`} tone="muted">
              Today will aim at the Starter version until you grow it again.
            </QText>
          ) : null}
          {choices[r.habitId] === "grow" ? (
            <View style={{ gap: spacing.xs }}>
              <QText testID={`grow-hint-${r.habitId}`} tone="muted">
                The Starter version has stuck: saving aims at the full version again. Make it a bit
                bigger if you like.
              </QText>
              <QButton
                label="Edit the full version"
                variant="secondary"
                onPress={() => router.push(`/habit/${r.habitId}`)}
              />
            </View>
          ) : null}
        </QCard>
      ))}
      {extras && extras.trends.length > 0 ? (
        <QCard testID="review-trends" style={{ gap: spacing.xs }}>
          <QText variant="label">Trends</QText>
          {extras.trends.map((t) => (
            <QText key={t.habitId}>
              {t.name}: {t.line}
            </QText>
          ))}
        </QCard>
      ) : null}
      {extras && extras.milestonesDone > 0 ? (
        <QCard testID="review-milestones">
          <QText>
            {extras.milestonesDone} {extras.milestonesDone === 1 ? "milestone" : "milestones"} done
            this week.
          </QText>
        </QCard>
      ) : null}
      {journal && journal.count > 0 ? (
        <QCard testID="review-journal" style={{ gap: spacing.sm }}>
          <QText variant="label">Journal</QText>
          <QText tone="muted">
            {journal.count} {journal.count === 1 ? "entry" : "entries"} this week.
          </QText>
          {journal.changeLines.map((l, i) => (
            <QText key={i}>What I'll change: {l}</QText>
          ))}
        </QCard>
      ) : null}
      <QText variant="label">What will you change next week?</QText>
      <QInput testID="review-note" multiline value={note} onChangeText={setNote} />
      <QButton
        testID="review-save"
        label="Save review"
        onPress={async () => {
          await saveReview(await habitDb(), weekStart, choices, note, Date.now());
          router.back();
        }}
      />
    </QScreen>
  );
}

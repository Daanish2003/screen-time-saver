import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import {
  monthOf,
  setYearlyFocusWord,
  saveMonthlyReview,
  saveRatings,
  summarizeMonth,
  type MonthSummary,
} from "@/lib/life-wheel-store";
import { reporter } from "@/lib/log";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

const RATINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * Monthly review: rate each Area 1 to 10 beside last month, Goals done, the month's Identity
 * score, next month's focus and the yearly focus word. Optional: it never blocks the Weekly review.
 */
export default function MonthlyReview() {
  const router = useRouter();
  const [month] = useState(() => monthOf(dayOf(Date.now())));
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [focus, setFocus] = useState("");
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const s = await summarizeMonth(await habitDb(), month, Date.now());
      setSummary(s);
      setFocus(s.focus);
      setWord(s.focusWord ?? "");
      setRatings(
        Object.fromEntries(
          s.wheel.filter((w) => w.current !== null).map((w) => [w.areaId, w.current as number]),
        ),
      );
    })().catch(reporter("monthly-review"));
  }, [month]);

  if (!summary) return <QScreen />;
  return (
    <QScreen>
      <Stack.Screen options={{ title: "Monthly review" }} />
      <QCard testID="monthly-focus-word" style={{ gap: spacing.sm }}>
        <QText variant="label">Your word for the year</QText>
        <QInput
          testID="monthly-focus-word-input"
          placeholder="One word for this year"
          value={word}
          onChangeText={setWord}
        />
      </QCard>

      <QText variant="title" accessibilityRole="header">
        Life wheel
      </QText>
      <QText tone="muted">How satisfied are you with each Area? 1 to 10.</QText>
      {summary.wheel.map((w) => (
        <QCard key={w.areaId} testID={`wheel-${w.areaId}`} style={{ gap: spacing.sm }}>
          <QText variant="title">{w.name}</QText>
          <QText tone="muted">
            {w.previous === null ? "Not rated last month" : `Last month ${w.previous}`}
            {ratings[w.areaId] ? `, this month ${ratings[w.areaId]}` : ""}
          </QText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {RATINGS.map((n) => (
              <QChip
                key={n}
                label={String(n)}
                selected={ratings[w.areaId] === n}
                onPress={() => setRatings((cur) => ({ ...cur, [w.areaId]: n }))}
              />
            ))}
          </View>
        </QCard>
      ))}
      {summary.suggestion ? (
        <QCard testID="wheel-suggestion">
          <QText>{summary.suggestion.text}</QText>
          <QText variant="caption" tone="muted">
            Only a suggestion. Nothing is created unless you add it yourself.
          </QText>
        </QCard>
      ) : null}

      <QCard style={{ gap: spacing.xs }}>
        <QText variant="title">This month</QText>
        <QText>
          {summary.milestonesDone.length} milestone
          {summary.milestonesDone.length === 1 ? "" : "s"} done
          {summary.goalsFinished.length > 0
            ? `, ${summary.goalsFinished.length} Goal finished`
            : ""}
        </QText>
        {summary.milestonesDone.map((m, i) => (
          <QText key={i} tone="muted">
            {m.goalTitle}: {m.title}
          </QText>
        ))}
        <QText testID="monthly-identity">Identity score {summary.identityScore}</QText>
      </QCard>

      <QText variant="label">Next month's focus</QText>
      <QInput testID="monthly-focus" multiline value={focus} onChangeText={setFocus} />
      {error ? <QText accessibilityRole="alert">{error}</QText> : null}
      <QButton
        testID="monthly-save"
        label="Save review"
        onPress={async () => {
          const db = await habitDb();
          const now = Date.now();
          await saveRatings(db, month, ratings, now);
          await saveMonthlyReview(db, month, focus, now);
          if (word.trim() && word.trim() !== (summary.focusWord ?? "")) {
            const r = await setYearlyFocusWord(db, month.slice(0, 4), word, now);
            if (!r.ok) return setError(r.error);
          }
          router.back();
        }}
      />
    </QScreen>
  );
}

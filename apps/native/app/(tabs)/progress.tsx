import { useRouter } from "expo-router";
import { View } from "react-native";

import {
  QCard,
  QLinkRow,
  QLoading,
  QProgressBar,
  QScreen,
  QSkeletonCard,
  QText,
} from "@/components/ui";
import { progressBlocks } from "@/lib/progress-tab";
import { useProgressTab } from "@/lib/use-progress-tab";
import { spacing } from "@/theme";

const DRILL = [
  { kind: "writing", label: "Writing and reading", hint: "Words, chapters, books" },
  { kind: "mood", label: "Mood and sleep", hint: "Check-ins beside sleep and Habits" },
  { kind: "habits", label: "Habits", hint: "Streaks and Identity score" },
  { kind: "reset", label: "Reset", hint: "Triggers, time of day, Urges resisted" },
  { kind: "screen", label: "Screen time", hint: "Today, last 7 days, by app, Blocks" },
] as const;

/**
 * Progress: the Life wheel as the hero, then at most five blocks (Goals, Measurement trends, one
 * neutral cross-Area card, reviews, drill-downs). A block with nothing to show is not rendered.
 */
export default function ProgressScreen() {
  const router = useRouter();
  const data = useProgressTab();

  if (!data) {
    return (
      <QScreen title="Progress">
        <QLoading label="Loading your progress" />
        <QSkeletonCard lines={3} />
        <QSkeletonCard />
      </QScreen>
    );
  }

  const rated = data.wheel.filter((w) => w.current !== null);
  const blocks = progressBlocks({
    goals: data.goals.length,
    trends: data.trends.length,
    cross: data.cross !== null,
  });

  return (
    <QScreen title="Progress">
      <QCard variant="hero" testID="progress-wheel" style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Life wheel
        </QText>
        {rated.length === 0 ? (
          <QText>Rate each Area from 1 to 10 once a month to see your wheel.</QText>
        ) : (
          data.wheel.map((w) => (
            <View key={w.areaId} testID={`wheel-${w.areaId}`} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <QText>{w.name}</QText>
                <QText tone="muted">
                  {w.current ?? "-"}
                  {w.previous !== null ? ` (last month ${w.previous})` : ""}
                </QText>
              </View>
              <QProgressBar
                height={6}
                fraction={(w.current ?? 0) / 10}
                label={`${w.name}, ${w.current ?? "not rated"} of 10`}
              />
            </View>
          ))
        )}
      </QCard>

      {blocks.map((b) => {
        switch (b) {
          case "goals":
            return (
              <QCard key={b} testID="progress-goals" style={{ gap: spacing.sm }}>
                <QText variant="title" accessibilityRole="header">
                  Goals
                </QText>
                {data.goals.map((g) => (
                  <View key={g.id} testID={`goal-${g.id}`}>
                    <QText>{g.title}</QText>
                    <QText variant="caption" tone="muted">
                      {g.progress.label}
                    </QText>
                  </View>
                ))}
                <QLinkRow label="All Goals" onPress={() => router.push("/goals")} />
              </QCard>
            );
          case "trends":
            return (
              <QCard key={b} testID="progress-trends" style={{ gap: spacing.sm }}>
                <QText variant="title" accessibilityRole="header">
                  Trends
                </QText>
                {data.trends.map((t) => (
                  <View key={t.habitId} testID={`trend-${t.habitId}`}>
                    <QText>{t.name}</QText>
                    <QText variant="caption" tone="muted">
                      {t.line}
                    </QText>
                  </View>
                ))}
              </QCard>
            );
          case "cross":
            return (
              <QCard key={b} testID="progress-cross">
                <QText>{data.cross}</QText>
              </QCard>
            );
          case "review":
            return (
              <QCard key={b} testID="progress-reviews">
                <QLinkRow
                  testID="link-goals"
                  label="Goals"
                  hint="Milestones and the Habits that go with them"
                  onPress={() => router.push("/goals")}
                />
                <QLinkRow
                  testID="link-weekly-review"
                  label="Weekly review"
                  hint="Keep, shrink or grow each Habit"
                  onPress={() => router.push("/weekly-review")}
                />
                <QLinkRow
                  testID="link-monthly-review-row"
                  label="Monthly review"
                  hint="Life wheel, Goals done, next month's focus"
                  onPress={() => router.push("/monthly-review")}
                />
              </QCard>
            );
          case "drill":
            return (
              <QCard key={b} testID="progress-drill">
                {DRILL.map((d) => (
                  <QLinkRow
                    key={d.kind}
                    testID={`drill-${d.kind}`}
                    label={d.label}
                    hint={d.hint}
                    onPress={() => router.push(`/progress-detail?kind=${d.kind}`)}
                  />
                ))}
              </QCard>
            );
        }
      })}
    </QScreen>
  );
}

import { useEffect } from "react";
import { View } from "react-native";

import { QCard, QText } from "@/components/ui";
import type { HabitResetInsights } from "@/lib/habit-reset-insights";
import { useInstalledLabels } from "@/lib/use-installed-labels";
import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

const pct = (rate: number) => `${Math.round(rate * 100)}%`;

/** The old Insights cards for Habits and for Reset triggers, one at a time (Progress drill-down). */
export function HabitsAndReset({
  data,
  show,
}: {
  data: HabitResetInsights;
  show: "habits" | "reset";
}) {
  const { colors } = useQuestTheme();
  const { labels, reload } = useInstalledLabels();
  useEffect(reload, [reload]);
  const { habits, reset } = data;
  const topTriggers = reset.triggers.slice(0, 5);
  const heatMax = Math.max(...reset.heatmap.map((b) => b.count), 1);
  return (
    <>
      {show === "habits" ? (
        <QCard testID="insights-habits" style={{ gap: spacing.sm }}>
          <QText variant="title" accessibilityRole="header">
            Habits
          </QText>
          {habits.active === 0 ? (
            <QText tone="muted">No Habits yet. Add one from Today.</QText>
          ) : (
            <>
              <View testID="habits-kept" style={row}>
                <QText>Kept in the last 7 days</QText>
                <QText tone="muted">{habits.kept}</QText>
              </View>
              <View testID="habits-identity" style={row}>
                <QText>Identity score (30 days)</QText>
                <QText tone="muted">{habits.identityScore}</QText>
              </View>
              {habits.perHabit.map((h) => (
                <View key={h.id} testID={`habit-streak-${h.id}`} style={row}>
                  <QText style={{ flex: 1 }} numberOfLines={1}>
                    {h.name}
                  </QText>
                  <QText tone="muted">
                    {h.streak} day streak · {h.keptDays} kept
                  </QText>
                </View>
              ))}
            </>
          )}
        </QCard>
      ) : (
        <QCard testID="insights-reset" style={{ gap: spacing.sm }}>
          <QText variant="title" accessibilityRole="header">
            Reset: Triggers
          </QText>
          {reset.total === 0 ? (
            <QText tone="muted">No urges logged in the last 30 days.</QText>
          ) : (
            <>
              {topTriggers.map((t) => (
                <View key={t.trigger} testID={`trigger-${t.trigger}`} style={row}>
                  <QText>{t.trigger}</QText>
                  <QText tone="muted">{t.count}</QText>
                </View>
              ))}
              {reset.sources.length > 0 && (
                <>
                  <QText variant="caption" tone="muted">
                    By app or Site
                  </QText>
                  {reset.sources.slice(0, 5).map((src) => (
                    <View key={src.key} testID={`source-${src.key}`} style={row}>
                      <QText>{src.kind === "app" ? (labels[src.key] ?? src.key) : src.key}</QText>
                      <QText tone="muted">{src.count}</QText>
                    </View>
                  ))}
                </>
              )}
              <QText variant="caption" tone="muted">
                Time of day
              </QText>
              <View style={{ flexDirection: "row", gap: spacing.xs }}>
                {reset.heatmap.map((b) => (
                  <View
                    key={b.label}
                    testID={`heat-${b.label}`}
                    accessible
                    accessibilityLabel={`${b.label}, ${b.count} ${b.count === 1 ? "urge" : "urges"}`}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      padding: spacing.sm,
                      borderRadius: radius.sm,
                      backgroundColor: colors.primary,
                      opacity: b.count === 0 ? 0.15 : 0.3 + 0.7 * (b.count / heatMax),
                    }}
                  >
                    <QText variant="caption">{b.label}</QText>
                    <QText>{b.count}</QText>
                  </View>
                ))}
              </View>
              <View testID="urge-rate" style={row}>
                <QText>Resisted</QText>
                <QText tone="muted">
                  {reset.resisted} of {reset.total} ({pct(reset.resistedRate ?? 0)}) · gave in{" "}
                  {reset.gaveIn}
                </QText>
              </View>
            </>
          )}
        </QCard>
      )}
    </>
  );
}

const row = {
  flexDirection: "row",
  justifyContent: "space-between",
  gap: spacing.md,
} as const;

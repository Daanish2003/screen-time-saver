import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";

import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { Ring } from "@/components/ring";
import { Companion, QCard, QProgressBar, QScreen, QText, QTrail } from "@/components/ui";
import { refreshProgress } from "@/lib/db/progress";
import { useCompanionState } from "@/lib/use-companion-state";
import { todayUsage } from "@/lib/db/usage";
import { loadInstalledApps } from "@/lib/installed-apps";
import type { ProgressResult } from "@/lib/progress";
import { buildTrail, companionStateFor, weeklyGoals } from "@/lib/quest-map";
import { formatMinutes, minutes, type DailyUsage } from "@/lib/usage";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../../modules/blocker";
import { reporter } from "@/lib/log";

const DEFAULT_GOAL_MIN = 180;

export default function Home() {
  const { colors } = useQuestTheme();
  const [rows, setRows] = useState<DailyUsage[]>([]);
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const goal = Number(Blocker.getItem("daily_goal_min")) || DEFAULT_GOAL_MIN;

  // On open (and whenever the tab regains focus): roll Stays and reconcile with UsageStats.
  useFocusEffect(
    useCallback(() => {
      todayUsage().then(setRows).catch(reporter("index"));
      refreshProgress().then(setProgress).catch(reporter("index"));
      try {
        setLabels(Object.fromEntries(loadInstalledApps().map((a) => [a.pkg, a.label])));
      } catch {
        // labels fall back to package names
      }
    }, []),
  );

  const total = minutes(rows.reduce((sum, r) => sum + r.ms, 0));
  const top = [...rows].sort((a, b) => b.ms - a.ms).slice(0, 6);
  const quests = progress?.quests ?? [];
  const trail = useMemo(
    () => buildTrail({ quests, usedMin: total, goalMin: goal }),
    [quests, total, goal],
  );
  const weekly = useMemo(() => weeklyGoals(quests), [quests]);
  const daily = quests.filter((q) => q.period === "daily");
  const companion = companionStateFor({
    usedMin: total,
    goalMin: goal,
    dailyDone: daily.filter((q) => q.done).length,
    dailyTotal: daily.length,
  });
  const over = total > goal;
  const mood = useCompanionState({ progress });

  return (
    <QScreen>
      <BlockingOffBanner />
      <View style={{ alignItems: "center" }}>
        <Companion state={mood === "celebrating" ? mood : companion} size={96} />
      </View>

      <View
        style={{ alignItems: "center" }}
        accessible
        accessibilityLabel={`Today, ${formatMinutes(total)} of ${formatMinutes(goal)} goal`}
      >
        <QText tone="muted">Today</QText>
        <View style={{ marginVertical: spacing.lg }}>
          <Ring
            size={220}
            pct={total / goal}
            color={over ? colors.danger : colors.primary}
            track={colors.surfaceMuted}
          >
            <QText testID="ring-total" variant="display">
              {formatMinutes(total)}
            </QText>
            <QText tone="muted">of {formatMinutes(goal)} goal</QText>
          </Ring>
        </View>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
        <QText testID="home-streak" variant="label">
          {progress?.streak ?? 0}-day Streak
        </QText>
        <QText testID="home-points" variant="label">
          {progress?.points ?? 0} Points
        </QText>
      </View>

      <QCard testID="home-trail" style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Today's trail
        </QText>
        <QTrail nodes={trail} />
      </QCard>

      <QCard testID="home-weekly" variant="tinted" style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header" style={{ color: colors.onSecondary }}>
          This week
        </QText>
        {weekly.total === 0 ? (
          <QText style={{ color: colors.onSecondary }}>No weekly goals yet.</QText>
        ) : (
          <>
            <QText style={{ color: colors.onSecondary }}>
              {weekly.done} of {weekly.total} weekly goals done
            </QText>
            {weekly.items.map((g) => (
              <View key={g.id} testID={`weekly-${g.id}`} style={{ gap: spacing.xs }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <QText style={{ flex: 1, color: colors.onSecondary }}>
                    {g.done ? "✓ " : ""}
                    {g.title}
                  </QText>
                  <QText style={{ color: colors.onSecondary }}>{g.detail}</QText>
                </View>
                <QProgressBar
                  fraction={g.fraction}
                  tone={g.done ? "success" : "primary"}
                  label={`${g.title}, ${g.detail}`}
                />
              </View>
            ))}
          </>
        )}
      </QCard>

      {/* SLOT(#60): weekly boss card goes here, directly under the weekly goals. */}
      <View testID="weekly-boss-slot" />

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Most used today
        </QText>
        {top.length === 0 ? (
          <QText tone="muted">No usage recorded yet today.</QText>
        ) : (
          top.map((r) => (
            <View
              key={r.pkg}
              accessible
              accessibilityLabel={`${labels[r.pkg] ?? r.pkg}, ${formatMinutes(minutes(r.ms))}, ${r.opens} ${r.opens === 1 ? "open" : "opens"}`}
              style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}
            >
              <QText style={{ flex: 1 }} numberOfLines={1}>
                {labels[r.pkg] ?? r.pkg}
              </QText>
              <QText tone="muted">
                {formatMinutes(minutes(r.ms))} · {r.opens} {r.opens === 1 ? "open" : "opens"}
              </QText>
            </View>
          ))
        )}
      </QCard>
    </QScreen>
  );
}

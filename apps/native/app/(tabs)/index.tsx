import { View } from "react-native";

import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { BossCard } from "@/components/boss-card";
import { IntentCheckin } from "@/components/intent-checkin";
import { ResetCard } from "@/components/reset-card";
import { Ring } from "@/components/ring";
import { TodayHabits } from "@/components/today-habits";
import {
  Companion,
  QCard,
  QLoading,
  QProgressBar,
  QScreen,
  QSkeletonCard,
  QText,
  QTrail,
} from "@/components/ui";
import { formatMinutes, minutes } from "@/lib/usage";
import { useHomeData } from "@/lib/use-home-data";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

export default function Home() {
  const { colors } = useQuestTheme();
  const { loaded, total, goal, over, top, labels, progress, trail, weekly, mood } = useHomeData();

  if (!loaded) {
    return (
      <QScreen>
        <QLoading />
        <QSkeletonCard />
        <QSkeletonCard lines={3} />
      </QScreen>
    );
  }

  return (
    <QScreen>
      <BlockingOffBanner />
      <IntentCheckin />
      <TodayHabits />
      <View style={{ alignItems: "center" }}>
        <Companion state={mood} size={96} />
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

      <ResetCard />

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

      <View testID="weekly-boss-slot">{progress ? <BossCard boss={progress.boss} /> : null}</View>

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

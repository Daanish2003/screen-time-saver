import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { BossCard } from "@/components/boss-card";
import { BuyFreeze } from "@/components/buy-freeze";
import { QuestList } from "@/components/progress-cards";
import { RewardsCard } from "@/components/rewards-card";
import { ShareProgress } from "@/components/share-card";
import { QCard, QScreen, QText } from "@/components/ui";
import { loadInsights } from "@/lib/db/insights";
import { refreshProgress, unlockedBadgeIds } from "@/lib/db/progress";
import { reporter } from "@/lib/log";
import { BADGES, type ProgressResult } from "@/lib/progress";
import { spacing } from "@/theme";

/** Everything you earn: Points and Rewards, Badges, the Weekly challenge and Quests. */
export default function Rewards() {
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [badges, setBadges] = useState<string[]>([]);
  const [week, setWeek] = useState<{ weekMs: number; previousWeekMs: number; wentBack: number }>();
  const refresh = useCallback(() => {
    refreshProgress()
      .then(async (p) => {
        setProgress(p);
        const [now, before] = await Promise.all([
          loadInsights(),
          loadInsights(Date.now() - 7 * 86_400_000),
        ]);
        setWeek({ weekMs: now.totalMs, previousWeekMs: before.totalMs, wentBack: now.wentBack });
        setBadges(await unlockedBadgeIds());
      })
      .catch(reporter("rewards"));
  }, []);
  useFocusEffect(refresh);

  return (
    <QScreen pushed>
      {progress ? (
        <>
          <QCard variant="tinted" style={{ gap: spacing.xs }}>
            <QText testID="you-points" variant="display" tone="onSecondary">
              {progress.points} Points
            </QText>
            <QText tone="onSecondary">
              Points are spendable. They come from Focus Sessions, days under your Limits and
              Quests. XP only grows and sets your Level.
            </QText>
            <QText testID="you-xp" tone="onSecondary">
              {progress.xp} XP · Level {progress.level.level}
            </QText>
          </QCard>
          <RewardsCard points={progress.points} onSpent={refresh} />
          <BuyFreeze points={progress.points} held={progress.freezes} onBought={refresh} />
          <View testID="weekly-boss-slot">
            <BossCard boss={progress.boss} />
          </View>
          <QuestList
            title="Daily Quests"
            quests={progress.quests.filter((q) => q.period === "daily")}
          />
          <QuestList
            title="Weekly Quests"
            quests={progress.quests.filter((q) => q.period === "weekly")}
          />
        </>
      ) : null}
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Badges
        </QText>
        <QText variant="caption" tone="muted">
          A Badge is a permanent award for a milestone.
        </QText>
        {BADGES.map((b) => {
          const got = badges.includes(b.id);
          return (
            <View
              key={b.id}
              testID={`badge-${b.id}`}
              accessible
              accessibilityLabel={`${got ? "Unlocked" : "Locked"}: ${b.title}. ${b.description}`}
              style={{ opacity: got ? 1 : 0.5 }}
            >
              <QText>
                {got ? "Unlocked: " : "Locked: "}
                {b.title}
              </QText>
              <QText variant="caption" tone="muted">
                {b.description}
              </QText>
            </View>
          );
        })}
      </QCard>
      {progress && week ? (
        <View style={{ gap: spacing.sm }}>
          <ShareProgress
            scope="week"
            stats={{ level: progress.level.level, streak: progress.streak, ...week }}
          />
          <ShareProgress
            scope="level"
            label="Share Level"
            testID="share-level"
            stats={{ level: progress.level.level, streak: progress.streak, ...week }}
          />
        </View>
      ) : null}
    </QScreen>
  );
}

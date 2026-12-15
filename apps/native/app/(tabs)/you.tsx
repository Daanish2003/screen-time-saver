import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { QuestList } from "@/components/progress-cards";
import { BuyFreeze } from "@/components/buy-freeze";
import { DataTransfer } from "@/components/data-transfer";
import { ShareProgress } from "@/components/share-card";
import { RewardsCard } from "@/components/rewards-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { QCard, QLinkRow, QProgressBar, QScreen, QText } from "@/components/ui";
import { loadInsights } from "@/lib/db/insights";
import { refreshProgress, unlockedBadgeIds } from "@/lib/db/progress";
import { reporter } from "@/lib/log";
import { BADGES, type ProgressResult } from "@/lib/progress";
import { spacing } from "@/theme";

export default function You() {
  const router = useRouter();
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
      .catch(reporter("you"));
  }, []);
  useFocusEffect(refresh);
  const link = (
    label: string,
    href: "/reason-log" | "/onboarding" | "/schedules" | "/settings",
  ) => (
    <QLinkRow
      key={href}
      testID={`link-${href.slice(1)}`}
      label={label}
      onPress={() => router.push(href)}
    />
  );
  return (
    <QScreen title="You" headerRight={<ThemeToggle />}>
      <QCard>{link("Settings, blocking status and Heartbeat", "/settings")}</QCard>
      {progress ? (
        <>
          <QCard style={{ gap: spacing.sm }}>
            <QText variant="title" accessibilityRole="header">
              Level {progress.level.level}
            </QText>
            <QProgressBar
              fraction={
                progress.level.forNext > 0 ? progress.level.intoLevel / progress.level.forNext : 0
              }
              label={`Level ${progress.level.level}, ${progress.level.intoLevel} of ${progress.level.forNext} XP to next Level`}
            />
            <QText testID="you-xp" tone="muted">
              {progress.xp} XP · {progress.level.intoLevel}/{progress.level.forNext} to next Level ·{" "}
              {progress.points} Points · {progress.streak}-day Streak
            </QText>
          </QCard>
          {week ? (
            <>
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
            </>
          ) : null}
          <BuyFreeze points={progress.points} held={progress.freezes} onBought={refresh} />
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
      <RewardsCard points={progress?.points ?? 0} onSpent={refresh} />
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Badges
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
      <DataTransfer onImported={refresh} />
      <QCard>
        {link("Schedules and Pause", "/schedules")}
        {link("Reason log", "/reason-log")}
        {link("Permissions setup", "/onboarding")}
      </QCard>
    </QScreen>
  );
}

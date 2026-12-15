import { useFocusEffect, useRouter } from "expo-router";
import { Card } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { ThemeToggle } from "@/components/theme-toggle";
import { QuestList } from "@/components/progress-cards";
import { BossCard } from "@/components/boss-card";
import { BuyFreeze } from "@/components/buy-freeze";
import { RewardsCard } from "@/components/rewards-card";
import { refreshProgress, unlockedBadgeIds } from "@/lib/db/progress";
import { BADGES, type ProgressResult } from "@/lib/progress";
import { reporter } from "@/lib/log";

export default function You() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [badges, setBadges] = useState<string[]>([]);
  const refresh = useCallback(() => {
    refreshProgress()
      .then(async (p) => {
        setProgress(p);
        setBadges(await unlockedBadgeIds());
      })
      .catch(reporter("you"));
  }, []);
  useFocusEffect(refresh);
  const link = (
    label: string,
    href: "/reason-log" | "/onboarding" | "/schedules" | "/settings",
  ) => (
    <Pressable
      key={href}
      testID={`link-${href.slice(1)}`}
      onPress={() => router.push(href)}
      className="flex-row justify-between py-2"
    >
      <Text className="text-foreground">{label}</Text>
      <Text className="text-muted">›</Text>
    </Pressable>
  );
  return (
    <Container className="p-6">
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-3xl font-bold text-foreground">You</Text>
        <ThemeToggle />
      </View>
      <Card variant="secondary" className="p-4 mb-4">
        {link("Settings, blocking status and Heartbeat", "/settings")}
      </Card>
      {progress ? (
        <>
          <Card variant="secondary" className="p-4 mb-4">
            <Card.Title>Level {progress.level.level}</Card.Title>
            <Text testID="you-xp" className="text-muted">
              {progress.xp} XP · {progress.level.intoLevel}/{progress.level.forNext} to next Level ·{" "}
              {progress.points} Points · {progress.streak}-day Streak
            </Text>
          </Card>
          <BossCard boss={progress.boss} />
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
      <Card variant="secondary" className="p-4 gap-2 mb-4">
        <Card.Title>Badges</Card.Title>
        {BADGES.map((b) => {
          const got = badges.includes(b.id);
          return (
            <View key={b.id} testID={`badge-${b.id}`} className={got ? "" : "opacity-40"}>
              <Text className="text-foreground">
                {got ? "Unlocked: " : "Locked: "}
                {b.title}
              </Text>
              <Text className="text-muted text-xs">{b.description}</Text>
            </View>
          );
        })}
      </Card>
      <Card variant="secondary" className="p-4">
        {link("Schedules and Pause", "/schedules")}
        {link("Reason log", "/reason-log")}
        {link("Permissions setup", "/onboarding")}
      </Card>
    </Container>
  );
}

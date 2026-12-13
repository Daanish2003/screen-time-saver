import { useFocusEffect, useRouter } from "expo-router";
import { Card } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { ThemeToggle } from "@/components/theme-toggle";
import { QuestList } from "@/components/progress-cards";
import { RewardsCard } from "@/components/rewards-card";
import { refreshProgress, unlockedBadgeIds } from "@/lib/db/progress";
import { runHealthCheck } from "@/lib/health-runtime";
import { BADGES, type ProgressResult } from "@/lib/progress";

import Blocker from "../../modules/blocker";

export default function You() {
  const router = useRouter();
  const [status, setStatus] = useState({ off: false, beat: null as number | null });
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [badges, setBadges] = useState<string[]>([]);
  const refresh = useCallback(() => {
    refreshProgress()
      .then(async (p) => {
        setProgress(p);
        setBadges(await unlockedBadgeIds());
      })
      .catch(() => {});
  }, []);
  useFocusEffect(refresh);
  useFocusEffect(
    useCallback(() => {
      setStatus({ off: runHealthCheck().blockingOff, beat: Blocker.getHeartbeat() });
    }, []),
  );
  const link = (label: string, href: "/reason-log" | "/onboarding" | "/schedules") => (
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
        <Card.Title>Blocking status</Card.Title>
        <Text className="text-foreground">{status.off ? "Off" : "On"}</Text>
        <Text className="text-muted">
          Last heartbeat: {status.beat ? new Date(status.beat).toLocaleTimeString() : "never"}
        </Text>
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

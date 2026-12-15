import { useFocusEffect } from "expo-router";
import { Card, useThemeColor } from "heroui-native";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";

import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { Container } from "@/components/container";
import { Companion } from "@/components/ui";
import { Ring } from "@/components/ring";
import { QuestList } from "@/components/progress-cards";
import { refreshProgress } from "@/lib/db/progress";
import { useCompanionState } from "@/lib/use-companion-state";
import { todayUsage } from "@/lib/db/usage";
import type { ProgressResult } from "@/lib/progress";
import { loadInstalledApps } from "@/lib/installed-apps";
import { formatMinutes, minutes, type DailyUsage } from "@/lib/usage";

import Blocker from "../../modules/blocker";
import { reporter } from "@/lib/log";

const DEFAULT_GOAL_MIN = 180;

export default function Home() {
  const accent = useThemeColor("accent");
  const [rows, setRows] = useState<DailyUsage[]>([]);
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const goal = Number(Blocker.getItem("daily_goal_min")) || DEFAULT_GOAL_MIN;
  const mood = useCompanionState({ progress });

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

  return (
    <Container className="p-6">
      <BlockingOffBanner />
      <View className="items-center">
        <Companion
          state={mood === "celebrating" ? mood : total > goal ? "idle" : "happy"}
          size={96}
        />
      </View>
      <Text className="text-muted text-center">Today</Text>
      <View className="items-center my-5">
        <Ring size={240} pct={total / goal} color={total > goal ? "#ff453a" : accent}>
          <Text testID="ring-total" className="text-4xl font-bold text-foreground">
            {formatMinutes(total)}
          </Text>
          <Text className="text-muted">of {formatMinutes(goal)} goal</Text>
        </Ring>
      </View>
      <View className="flex-row justify-around mb-4">
        <Text testID="home-streak" className="text-foreground font-semibold">
          {progress?.streak ?? 0}-day Streak
        </Text>
        <Text testID="home-points" className="text-foreground font-semibold">
          {progress?.points ?? 0} Points
        </Text>
      </View>
      {progress ? (
        <QuestList
          title="Today's Quests"
          quests={progress.quests.filter((q) => q.period === "daily")}
        />
      ) : null}
      <Card variant="secondary" className="p-4 gap-3">
        <Card.Title>Most used today</Card.Title>
        {top.length === 0 ? (
          <Text className="text-muted">No usage recorded yet today.</Text>
        ) : (
          top.map((r) => (
            <View key={r.pkg} className="flex-row justify-between">
              <Text className="text-foreground flex-1" numberOfLines={1}>
                {labels[r.pkg] ?? r.pkg}
              </Text>
              <Text className="text-muted">
                {formatMinutes(minutes(r.ms))} · {r.opens} {r.opens === 1 ? "open" : "opens"}
              </Text>
            </View>
          ))
        )}
      </Card>
    </Container>
  );
}

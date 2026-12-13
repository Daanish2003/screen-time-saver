import { useFocusEffect } from "expo-router";
import { Card, useThemeColor } from "heroui-native";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";

import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { Container } from "@/components/container";
import { Ring } from "@/components/ring";
import { todayUsage } from "@/lib/db/usage";
import { loadInstalledApps } from "@/lib/installed-apps";
import { formatMinutes, minutes, type DailyUsage } from "@/lib/usage";

import Blocker from "../../modules/blocker";

const DEFAULT_GOAL_MIN = 180;

export default function Home() {
  const accent = useThemeColor("accent");
  const [rows, setRows] = useState<DailyUsage[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const goal = Number(Blocker.getItem("daily_goal_min")) || DEFAULT_GOAL_MIN;

  // On open (and whenever the tab regains focus): roll Stays and reconcile with UsageStats.
  useFocusEffect(
    useCallback(() => {
      todayUsage()
        .then(setRows)
        .catch(() => {});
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
      <Text className="text-muted text-center">Today</Text>
      <View className="items-center my-5">
        <Ring size={240} pct={total / goal} color={total > goal ? "#ff453a" : accent}>
          <Text testID="ring-total" className="text-4xl font-bold text-foreground">
            {formatMinutes(total)}
          </Text>
          <Text className="text-muted">of {formatMinutes(goal)} goal</Text>
        </Ring>
      </View>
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

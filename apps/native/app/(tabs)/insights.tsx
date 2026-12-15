import { useFocusEffect } from "expo-router";
import { Card, useThemeColor } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Share, Text, View } from "react-native";

import { loadInstalledApps } from "@/lib/installed-apps";
import { loadInsights } from "@/lib/db/insights";
import { weeklySummary, type Insights } from "@/lib/insights";
import { formatMinutes, minutes } from "@/lib/usage";

import Blocker from "../../modules/blocker";
import { reporter } from "@/lib/log";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CHART_H = 120;

const weekdayOf = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
};
const clock = (ms: number) =>
  new Date(ms).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });

export default function InsightsScreen() {
  const accent = useThemeColor("accent");
  const [data, setData] = useState<Insights | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      loadInsights().then(setData).catch(reporter("insights"));
      try {
        setLabels(Object.fromEntries(loadInstalledApps().map((a) => [a.pkg, a.label])));
      } catch {
        // labels fall back to package names
      }
      try {
        Blocker.scheduleSundayReport();
      } catch {
        // keeps working on a build without the native scheduler
      }
    }, []),
  );

  if (!data) {
    return (
      <View className="flex-1 p-6 pt-16">
        <Text className="text-muted">Loading...</Text>
      </View>
    );
  }

  const max = Math.max(...data.days.map((d) => d.ms), 1);
  const topApps = data.apps.slice(0, 8);
  const topMs = Math.max(...topApps.map((a) => a.ms), 1);
  const label = (pkg: string) => labels[pkg] ?? pkg;
  const share = () => {
    Share.share({ message: weeklySummary(data, labels), title: "My week" }).catch(
      reporter("insights"),
    );
  };

  return (
    <ScrollView className="flex-1" contentContainerClassName="p-6 pt-12 gap-4">
      <Text className="text-3xl font-bold text-foreground">Insights</Text>

      <Card variant="secondary" className="p-4 gap-3">
        <Card.Title>Last 7 days</Card.Title>
        <Text testID="insights-total" className="text-muted">
          {formatMinutes(minutes(data.totalMs))} total
        </Text>
        <View className="flex-row items-end justify-between" style={{ height: CHART_H + 36 }}>
          {data.days.map((d) => (
            <View key={d.day} className="items-center flex-1" testID={`bar-${d.day}`}>
              <Text className="text-muted text-xs">
                {d.ms > 0 ? formatMinutes(minutes(d.ms)) : ""}
              </Text>
              <View
                style={{
                  height: Math.max(d.ms > 0 ? 3 : 0, (d.ms / max) * CHART_H),
                  width: 20,
                  borderRadius: 4,
                  backgroundColor: accent,
                  marginVertical: 4,
                }}
              />
              <Text className="text-muted text-xs">{weekdayOf(d.day)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card variant="secondary" className="p-4 gap-3">
        <Card.Title>By app</Card.Title>
        {data.exemptMs > 0 && (
          <Text testID="insights-exempt" className="text-muted">
            {formatMinutes(minutes(data.exemptMs))} in payment, banking and phone apps. These are
            never blocked and never count toward Limits.
          </Text>
        )}
        {topApps.length === 0 ? (
          <Text className="text-muted">No usage recorded yet.</Text>
        ) : (
          topApps.map((a) => (
            <View key={a.pkg} className="gap-1">
              <View className="flex-row justify-between">
                <Text className="text-foreground flex-1" numberOfLines={1}>
                  {label(a.pkg)}
                  {a.exempt ? " (never blocked)" : ""}
                </Text>
                <Text className="text-muted">
                  {formatMinutes(minutes(a.ms))} · {a.opens} {a.opens === 1 ? "open" : "opens"}
                </Text>
              </View>
              <View
                style={{
                  height: 6,
                  width: `${(a.ms / topMs) * 100}%`,
                  borderRadius: 3,
                  backgroundColor: accent,
                }}
              />
            </View>
          ))
        )}
      </Card>

      <Card variant="secondary" className="p-4 gap-2">
        <Card.Title>Why you opened blocked apps</Card.Title>
        {data.reasons.length === 0 && data.wentBack === 0 ? (
          <Text className="text-muted">No blocks this week.</Text>
        ) : (
          <>
            {data.reasons.map((r) => (
              <View
                key={r.reason}
                className="flex-row justify-between"
                testID={`reason-${r.reason}`}
              >
                <Text className="text-foreground">{r.reason}</Text>
                <Text className="text-muted">{r.count}</Text>
              </View>
            ))}
            <View className="flex-row justify-between" testID="reason-went-back">
              <Text className="text-foreground">Went back instead</Text>
              <Text className="text-muted">{data.wentBack}</Text>
            </View>
          </>
        )}
      </Card>

      <Card variant="secondary" className="p-4 gap-2">
        <Card.Title>Unprotected gaps</Card.Title>
        {data.gaps.length === 0 ? (
          <Text className="text-muted">Blocking was on all week.</Text>
        ) : (
          data.gaps.map((g) => (
            <Text key={g.start} className="text-foreground" testID="gap-row">
              {clock(g.start)} to {clock(g.end)} (
              {formatMinutes(Math.max(1, minutes(g.end - g.start)))})
            </Text>
          ))
        )}
      </Card>

      <Pressable
        testID="share-weekly"
        onPress={share}
        className="rounded-xl py-3 items-center"
        style={{ backgroundColor: accent }}
      >
        <Text className="text-white font-semibold">Share weekly summary</Text>
      </Pressable>
    </ScrollView>
  );
}

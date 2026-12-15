import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Share, View } from "react-native";

import { QButton, QCard, QScreen, QStatTile, QText } from "@/components/ui";
import { loadInstalledApps } from "@/lib/installed-apps";
import { loadInsights } from "@/lib/db/insights";
import { weeklySummary, type Insights } from "@/lib/insights";
import { buildStatTiles } from "@/lib/quest-map";
import { formatMinutes, minutes } from "@/lib/usage";
import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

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

const row = { flexDirection: "row", justifyContent: "space-between", gap: spacing.md } as const;

export default function InsightsScreen() {
  const { colors } = useQuestTheme();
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

  const tiles = useMemo(() => (data ? buildStatTiles(data, labels) : []), [data, labels]);

  if (!data) {
    return (
      <QScreen title="Insights">
        <QText tone="muted">Loading...</QText>
      </QScreen>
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
    <QScreen title="Insights">
      <View
        testID="insights-tiles"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}
      >
        {tiles.map((t) => (
          <QStatTile
            key={t.id}
            testID={`tile-${t.id}`}
            label={t.label}
            value={t.value}
            hint={t.hint}
            a11y={t.a11y}
          />
        ))}
      </View>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Last 7 days
        </QText>
        <QText testID="insights-total" tone="muted">
          {formatMinutes(minutes(data.totalMs))} total
        </QText>
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            justifyContent: "space-between",
            height: CHART_H + 36,
          }}
        >
          {data.days.map((d) => (
            <View
              key={d.day}
              testID={`bar-${d.day}`}
              accessible
              accessibilityLabel={`${weekdayOf(d.day)}, ${formatMinutes(minutes(d.ms))}`}
              style={{ alignItems: "center", flex: 1 }}
            >
              <QText variant="caption" tone="muted">
                {d.ms > 0 ? formatMinutes(minutes(d.ms)) : ""}
              </QText>
              <View
                style={{
                  height: Math.max(d.ms > 0 ? 3 : 0, (d.ms / max) * CHART_H),
                  width: 20,
                  borderRadius: 4,
                  backgroundColor: colors.primary,
                  marginVertical: spacing.xs,
                }}
              />
              <QText variant="caption" tone="muted">
                {weekdayOf(d.day)}
              </QText>
            </View>
          ))}
        </View>
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          By app
        </QText>
        {data.exemptMs > 0 && (
          <QText testID="insights-exempt" tone="muted">
            {formatMinutes(minutes(data.exemptMs))} in payment, banking and phone apps. These are
            never blocked and never count toward Limits.
          </QText>
        )}
        {topApps.length === 0 ? (
          <QText tone="muted">No usage recorded yet.</QText>
        ) : (
          topApps.map((a) => (
            <View
              key={a.pkg}
              accessible
              accessibilityLabel={`${label(a.pkg)}, ${formatMinutes(minutes(a.ms))}, ${a.opens} ${a.opens === 1 ? "open" : "opens"}`}
              style={{ gap: spacing.xs }}
            >
              <View style={row}>
                <QText style={{ flex: 1 }} numberOfLines={1}>
                  {label(a.pkg)}
                  {a.exempt ? " (never blocked)" : ""}
                </QText>
                <QText tone="muted">
                  {formatMinutes(minutes(a.ms))} · {a.opens} {a.opens === 1 ? "open" : "opens"}
                </QText>
              </View>
              <View
                style={{
                  height: 6,
                  width: `${(a.ms / topMs) * 100}%`,
                  borderRadius: radius.sm,
                  backgroundColor: colors.primary,
                }}
              />
            </View>
          ))
        )}
      </QCard>

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Why you opened blocked apps
        </QText>
        {data.reasons.length === 0 && data.wentBack === 0 ? (
          <QText tone="muted">No blocks this week.</QText>
        ) : (
          <>
            {data.reasons.map((r) => (
              <View key={r.reason} testID={`reason-${r.reason}`} style={row}>
                <QText>{r.reason}</QText>
                <QText tone="muted">{r.count}</QText>
              </View>
            ))}
            <View testID="reason-went-back" style={row}>
              <QText>Went back instead</QText>
              <QText tone="muted">{data.wentBack}</QText>
            </View>
          </>
        )}
      </QCard>

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Unprotected gaps
        </QText>
        {data.gaps.length === 0 ? (
          <QText tone="muted">Blocking was on all week.</QText>
        ) : (
          data.gaps.map((g) => (
            <QText key={g.start} testID="gap-row">
              {g.kind === "payment" ? "Payment mode: " : ""}
              {clock(g.start)} to {clock(g.end)} (
              {formatMinutes(Math.max(1, minutes(g.end - g.start)))})
            </QText>
          ))
        )}
      </QCard>

      <QButton testID="share-weekly" label="Share weekly summary" onPress={share} />
    </QScreen>
  );
}

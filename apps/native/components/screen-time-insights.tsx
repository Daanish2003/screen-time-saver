import { Share, View } from "react-native";

import { QButton, QCard, QLoading, QProgressBar, QSkeletonCard, QText } from "@/components/ui";
import { isoWeekday } from "@/lib/habits";
import { weeklySummary } from "@/lib/insights";
import { WEEKDAY_NAMES } from "@/lib/schedules";
import { formatMinutes, minutes } from "@/lib/usage";
import { useInsightsData } from "@/lib/use-insights-data";
import { useScreenTimeToday } from "@/lib/use-screen-time-today";
import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { reporter } from "@/lib/log";

const CHART_H = 120;

const weekdayOf = (day: string) => WEEKDAY_NAMES[isoWeekday(day) - 1];
const clock = (ms: number) =>
  new Date(ms).toLocaleString([], {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const row = {
  flexDirection: "row",
  justifyContent: "space-between",
  gap: spacing.md,
} as const;

export function ScreenTimeInsights() {
  const { colors } = useQuestTheme();
  const { data, labels } = useInsightsData();
  const today = useScreenTimeToday();

  if (!data) {
    return (
      <>
        <QLoading label="Loading your week" />
        <QSkeletonCard lines={3} />
        <QSkeletonCard />
      </>
    );
  }

  const max = Math.max(...data.days.map((d) => d.ms), 1);
  const topApps = data.apps.slice(0, 8);
  const topMs = Math.max(...topApps.map((a) => a.ms), 1);
  const label = (pkg: string) => labels[pkg] ?? pkg;
  const share = () => {
    Share.share({
      message: weeklySummary(data, labels),
      title: "My week",
    }).catch(reporter("insights"));
  };

  return (
    <>
      <QCard testID="progress-today" style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Screen time today
        </QText>
        <QText testID="progress-today-value">
          {formatMinutes(today.total)} of {formatMinutes(today.goal)} goal
        </QText>
        <QProgressBar
          fraction={today.goal > 0 ? today.total / today.goal : 0}
          tone={today.total > today.goal ? "danger" : "primary"}
          label={`Screen time today, ${formatMinutes(today.total)} of ${formatMinutes(today.goal)} goal`}
        />
        <QText variant="caption" tone="muted">
          Change the goal in You, then Settings.
        </QText>
      </QCard>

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

      {data.sites.length > 0 && (
        <QCard testID="insights-sites" style={{ gap: spacing.sm }}>
          <QText variant="title" accessibilityRole="header">
            Sites
          </QText>
          <QText tone="muted">Counts only: Sites have no time totals.</QText>
          {data.sites.map((s) => (
            <View
              key={s.domain}
              accessible
              accessibilityLabel={`${s.domain}, ${s.blocks} blocks, ${s.passes} passes, ${s.urges} urges`}
              style={row}
            >
              <QText style={{ flex: 1 }} numberOfLines={1}>
                {s.domain}
              </QText>
              <QText tone="muted">
                {s.blocks} {s.blocks === 1 ? "block" : "blocks"} · {s.passes}{" "}
                {s.passes === 1 ? "pass" : "passes"} · {s.urges} {s.urges === 1 ? "urge" : "urges"}
              </QText>
            </View>
          ))}
        </QCard>
      )}

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Times blocking was off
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

      <QButton
        testID="share-weekly"
        label="Share weekly summary"
        variant="secondary"
        onPress={share}
      />
    </>
  );
}

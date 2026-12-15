import { useRouter } from "expo-router";
import { Share, View } from "react-native";

import {
  QButton,
  QCard,
  QLinkRow,
  QLoading,
  QProgressBar,
  QScreen,
  QSkeletonCard,
  QText,
} from "@/components/ui";
import type { HabitResetInsights } from "@/lib/habit-reset-insights";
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

const pct = (rate: number) => `${Math.round(rate * 100)}%`;

function HabitsAndReset({ data }: { data: HabitResetInsights }) {
  const { colors } = useQuestTheme();
  const { habits, reset } = data;
  const topTriggers = reset.triggers.slice(0, 5);
  const heatMax = Math.max(...reset.heatmap.map((b) => b.count), 1);
  return (
    <>
      <QCard testID="insights-habits" style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Habits
        </QText>
        {habits.active === 0 ? (
          <QText tone="muted">No Habits yet. Add one from Today.</QText>
        ) : (
          <>
            <View testID="habits-kept" style={row}>
              <QText>Kept in the last 7 days</QText>
              <QText tone="muted">{habits.kept}</QText>
            </View>
            <View testID="habits-identity" style={row}>
              <QText>Identity score (30 days)</QText>
              <QText tone="muted">{habits.identityScore}</QText>
            </View>
            {habits.perHabit.map((h) => (
              <View key={h.id} testID={`habit-streak-${h.id}`} style={row}>
                <QText style={{ flex: 1 }} numberOfLines={1}>
                  {h.name}
                </QText>
                <QText tone="muted">
                  {h.streak} day streak · {h.keptDays} kept
                </QText>
              </View>
            ))}
          </>
        )}
      </QCard>

      <QCard testID="insights-reset" style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Reset: Triggers
        </QText>
        {reset.total === 0 ? (
          <QText tone="muted">No urges logged in the last 30 days.</QText>
        ) : (
          <>
            {topTriggers.map((t) => (
              <View key={t.trigger} testID={`trigger-${t.trigger}`} style={row}>
                <QText>{t.trigger}</QText>
                <QText tone="muted">{t.count}</QText>
              </View>
            ))}
            <QText variant="caption" tone="muted">
              Time of day
            </QText>
            <View style={{ flexDirection: "row", gap: spacing.xs }}>
              {reset.heatmap.map((b) => (
                <View
                  key={b.label}
                  testID={`heat-${b.label}`}
                  accessible
                  accessibilityLabel={`${b.label}, ${b.count} ${b.count === 1 ? "urge" : "urges"}`}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    padding: spacing.sm,
                    borderRadius: radius.sm,
                    backgroundColor: colors.primary,
                    opacity: b.count === 0 ? 0.15 : 0.3 + 0.7 * (b.count / heatMax),
                  }}
                >
                  <QText variant="caption">{b.label}</QText>
                  <QText>{b.count}</QText>
                </View>
              ))}
            </View>
            <View testID="urge-rate" style={row}>
              <QText>Resisted</QText>
              <QText tone="muted">
                {reset.resisted} of {reset.total} ({pct(reset.resistedRate ?? 0)}) · gave in{" "}
                {reset.gaveIn}
              </QText>
            </View>
          </>
        )}
      </QCard>
    </>
  );
}

const row = {
  flexDirection: "row",
  justifyContent: "space-between",
  gap: spacing.md,
} as const;

export default function ProgressScreen() {
  const { colors } = useQuestTheme();
  const router = useRouter();
  const { data, habitReset, labels } = useInsightsData();
  const today = useScreenTimeToday();

  if (!data) {
    return (
      <QScreen title="Progress">
        <QLoading label="Loading your week" />
        <QSkeletonCard lines={3} />
        <QSkeletonCard />
      </QScreen>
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
    <QScreen title="Progress">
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

      <QCard>
        <QLinkRow
          testID="link-monthly-review"
          label="Monthly review"
          hint="Life wheel, Goals done and next month's focus"
          onPress={() => router.push("/monthly-review")}
        />
      </QCard>

      {habitReset && <HabitsAndReset data={habitReset} />}

      <QButton
        testID="share-weekly"
        label="Share weekly summary"
        variant="secondary"
        onPress={share}
      />
    </QScreen>
  );
}

import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { HabitsAndReset } from "@/components/habits-reset-insights";
import { ScreenTimeInsights } from "@/components/screen-time-insights";
import { QButton, QCard, QChip, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { addDays } from "@/lib/progress";
import { loadMoodTrend, MAX_CHECKINS_PER_DAY, saveCheckin, type TrendRow } from "@/lib/mood-store";
import { projectInsights, type ProjectInsight } from "@/lib/project-store";
import { readingInsights, type ReadingInsights } from "@/lib/reading-store";
import { useInsightsData } from "@/lib/use-insights-data";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

export type DetailKind = "writing" | "mood" | "habits" | "reset" | "screen";
const TITLES: Record<DetailKind, string> = {
  writing: "Writing and reading",
  mood: "Mood and sleep",
  habits: "Habits",
  reset: "Reset",
  screen: "Screen time",
};

function WritingAndReading() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectInsight[] | null>(null);
  const [reading, setReading] = useState<ReadingInsights | null>(null);
  useEffect(() => {
    (async () => {
      const db = await habitDb();
      setProjects(await projectInsights(db, Date.now()));
      setReading(await readingInsights(db));
    })().catch(reporter("progress-detail"));
  }, []);
  return (
    <>
      {(projects ?? []).map((p) => (
        <QCard key={p.projectId} testID={`project-${p.projectId}`} style={{ gap: spacing.xs }}>
          <QText variant="title">{p.title}</QText>
          <QText>
            {p.totalWords} words, {p.chapters} {p.chapters === 1 ? "chapter" : "chapters"}
          </QText>
          <QText tone="muted">Best writing streak {p.bestStreak} days</QText>
          {p.wordsPerWeek.slice(-4).map((w) => (
            <QText key={w.weekStart} tone="muted">
              Week of {w.weekStart}: {w.words} words
            </QText>
          ))}
        </QCard>
      ))}
      <QCard style={{ gap: spacing.xs }}>
        <QText variant="title">Reading</QText>
        <QText>Books finished: {reading?.booksFinished ?? 0}</QText>
        {(reading?.weekly ?? []).slice(-4).map((w) => (
          <QText key={`${w.weekStart}${w.unit}`} tone="muted">
            Week of {w.weekStart}: {w.total} {w.unit}
          </QText>
        ))}
        <QButton
          label="Open the reading log"
          variant="secondary"
          onPress={() => router.push("/reading")}
        />
      </QCard>
    </>
  );
}

const SCORES = [1, 2, 3, 4, 5];

function MoodAndSleep() {
  const router = useRouter();
  const [trend, setTrend] = useState<{ rows: TrendRow[]; copy: string } | null>(null);
  const [mood, setMood] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const load = async () => {
    const today = dayOf(Date.now());
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
    setTrend(await loadMoodTrend(await habitDb(), days));
  };
  useEffect(() => {
    Promise.resolve().then(load).catch(reporter("progress-detail"));
  }, []);
  const save = async () => {
    const r = await saveCheckin(await habitDb(), { mood, energy, note: "" }, Date.now());
    setMessage(r.ok ? "Saved." : r.error);
    if (r.ok) {
      setMood(0);
      setEnergy(0);
      await load();
    }
  };
  return (
    <>
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title">Check in</QText>
        <QText tone="muted">Up to {MAX_CHECKINS_PER_DAY} a day. Mood, then energy, 1 to 5.</QText>
        <View style={{ flexDirection: "row", gap: spacing.xs }}>
          {SCORES.map((n) => (
            <QChip key={n} label={`Mood ${n}`} selected={mood === n} onPress={() => setMood(n)} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: spacing.xs }}>
          {SCORES.map((n) => (
            <QChip
              key={n}
              label={`Energy ${n}`}
              selected={energy === n}
              onPress={() => setEnergy(n)}
            />
          ))}
        </View>
        <QButton label="Save check-in" disabled={!mood || !energy} onPress={save} />
        {message ? <QText tone="muted">{message}</QText> : null}
      </QCard>
      <QCard testID="mood-trend" style={{ gap: spacing.xs }}>
        <QText variant="title">Last 14 days</QText>
        <QText tone="muted">{trend?.copy}</QText>
        {(trend?.rows ?? []).map((r) => (
          <QText key={r.day} variant="caption">
            {r.day.slice(5)}: mood {r.mood ?? "-"}, energy {r.energy ?? "-"}, sleep {r.sleep ?? "-"}
            , Habits {r.habits}, Urges {r.urges}
          </QText>
        ))}
      </QCard>
      <QButton label="Open Sleep" variant="secondary" onPress={() => router.push("/sleep")} />
    </>
  );
}

function HabitsOrReset({ show }: { show: "habits" | "reset" }) {
  const { habitReset } = useInsightsData();
  return habitReset ? <HabitsAndReset data={habitReset} show={show} /> : null;
}

/** One Progress drill-down: the screen for [kind], with the old Insights tiles under Screen time. */
export default function ProgressDetail() {
  const { kind } = useLocalSearchParams<{ kind: DetailKind }>();
  const k: DetailKind = kind && kind in TITLES ? kind : "screen";
  return (
    <QScreen>
      <Stack.Screen options={{ title: TITLES[k] }} />
      {k === "writing" ? <WritingAndReading /> : null}
      {k === "mood" ? <MoodAndSleep /> : null}
      {k === "habits" || k === "reset" ? <HabitsOrReset show={k} /> : null}
      {k === "screen" ? <ScreenTimeInsights /> : null}
    </QScreen>
  );
}

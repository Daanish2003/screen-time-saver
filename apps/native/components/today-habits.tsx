import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";

import { QButton, QCard, QInput, QProgressBar, QSkeletonCard, QText } from "@/components/ui";
import { groupByArea } from "@/lib/areas";
import { habitDb } from "@/lib/db/habits";
import { loadGoals } from "@/lib/goal-store";
import { claimMoLine, moLineFor, pickMoEvent, type MoEvent } from "@/lib/mo-line";
import { dayOf } from "@/lib/usage";
import { reporter } from "@/lib/log";
import { EVENT_AWARDS } from "@/lib/progress-events";
import type { HabitLevel } from "@/lib/habits";
import { levelForValue } from "@/lib/measurements";
import { useHabitsData, type TodayHabit } from "@/lib/use-habits-data";
import { minTouchTarget, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

/**
 * Today's Habits: the Identity line, one "Next up" hero, and one shared checklist.
 * Tap a row to log it. Long-press (or the TalkBack actions menu) for Starter, Edit and Skip.
 */
export function TodayHabits({ onXp }: { onXp: (message: string) => void }) {
  const router = useRouter();
  const { colors } = useQuestTheme();
  const { loaded, identity, areas, today, log, logNumber, reviewDue, next, promptSets, planned } =
    useHabitsData();
  // Skipped only until the screen is left: nothing is stored, so tomorrow it is due again.
  const [skipped, setSkipped] = useState<string[]>([]);
  const [numberText, setNumberText] = useState("");
  // Mo's one line for today, only on an event; dismissing it does not bring another.
  const [moLine, setMoLine] = useState<string | null>(null);
  const sayMo = useCallback((events: MoEvent[], areaId: string) => {
    const event = pickMoEvent(events);
    if (!event) return;
    habitDb()
      .then((db) => claimMoLine(db, dayOf(Date.now())))
      .then((ok) => {
        if (ok) setMoLine(moLineFor(event, areaId));
      })
      .catch(reporter("mo"));
  }, []);
  // A Goal finished today is an event too.
  useEffect(() => {
    habitDb()
      .then(async (db) => {
        const day = dayOf(Date.now());
        const done = (await loadGoals(db)).find(
          (g) => g.finishedAt !== null && dayOf(g.finishedAt) === day,
        );
        if (done) sayMo(["goal"], done.areaId);
      })
      .catch(reporter("mo"));
  }, [sayMo]);
  if (!loaded) return <QSkeletonCard lines={3} />;

  const doLog = (id: string, level: HabitLevel) => {
    const t = today.find((x) => x.habit.id === id);
    const events: MoEvent[] = [];
    if (t && heroId === id) events.push("next-up");
    if (t?.status.recovery === "recover") events.push("recovered");
    return log(id, level)
      .then(() => {
        if (t) sayMo(events, t.habit.areaId);
        const xp = level === "starter" ? EVENT_AWARDS.habitStarter.xp : EVENT_AWARDS.habitFull.xp;
        onXp(`+${xp} XP`);
        // A communication Habit offers a skippable reflection once it is logged.
        if (promptSets[id] === "communication") router.push(`/reflect?habitId=${id}`);
      })
      .catch(reporter("habits"));
  };
  // Gratitude and the evening review are answered first: answering logs the Habit.
  const answersFirst = (id: string) =>
    promptSets[id] === "gratitude" || promptSets[id] === "evening-review";
  const doLogNumber = (id: string) => {
    const value = Number(numberText.replace(",", "."));
    if (numberText.trim() === "" || !Number.isFinite(value)) return;
    const t = today.find((x) => x.habit.id === id);
    const events: MoEvent[] = [];
    if (t && heroId === id) events.push("next-up");
    if (t?.status.recovery === "recover") events.push("recovered");
    logNumber(id, value)
      .then(() => {
        if (t) sayMo(events, t.habit.areaId);
        setNumberText("");
        // Full at (or past) the target earns the full XP; below it, the Starter amount.
        const level = t?.measurement ? levelForValue(t.measurement, value) : "starter";
        onXp(
          `+${(level === "starter" ? EVENT_AWARDS.habitStarter : EVENT_AWARDS.habitFull).xp} XP`,
        );
      })
      .catch(reporter("habits"));
  };
  const skip = (id: string) => setSkipped((s) => [...s, id]);
  const menu = (t: TodayHabit) =>
    Alert.alert(t.habit.name, `Starter version: ${t.habit.starter}`, [
      // A Measurement Habit needs a number, so the Starter option opens its detail to enter one.
      t.measurement
        ? {
            text: "Enter a number",
            onPress: () => router.push(`/habit/${t.habit.id}`),
          }
        : {
            text: "Do the Starter version",
            onPress: () => doLog(t.habit.id, "starter"),
          },
      { text: "Edit", onPress: () => router.push(`/habit/${t.habit.id}`) },
      { text: "Skip for now", onPress: () => skip(t.habit.id) },
      { text: "Cancel", style: "cancel" },
    ]);

  const due = today.filter((t) => !t.status.doneToday && !skipped.includes(t.habit.id));
  // The daily plan (when on) puts its picks first; otherwise the stack order decides.
  const plannedDue = planned
    .map((id) => due.find((t) => t.habit.id === id))
    .find((t): t is TodayHabit => !!t);
  const heroHabit =
    plannedDue ?? (next && due.find((t) => t.habit.id === next.habit.id)) ?? due[0] ?? null;
  const heroId = heroHabit?.habit.id;

  let hero: React.ReactNode;
  if (today.length === 0) {
    hero = identity ? (
      <QCard variant="tinted" style={{ gap: spacing.sm }}>
        <QText tone="onSecondary">No Habits today.</QText>
        <QButton
          testID="habit-new"
          label="New Habit"
          variant="ghost"
          onPress={() => router.push("/habit/new")}
        />
      </QCard>
    ) : (
      <QCard variant="hero" style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Who do you want to become?
        </QText>
        <QText>Pick an Identity, then add the first small Habit that proves it.</QText>
        <QButton
          testID="habit-new"
          label="Add your first Habit"
          variant="primary"
          size="lg"
          onPress={() => router.push("/habit/new")}
        />
      </QCard>
    );
  } else if (heroHabit) {
    const target = heroHabit.target;
    hero = (
      <QCard testID="habit-next" variant="hero" style={{ gap: spacing.md }}>
        <QText variant="label">Next up</QText>
        <QText variant="display" accessibilityRole="header">
          {heroHabit.habit.name}
        </QText>
        <QText>Starter version: {heroHabit.habit.starter}</QText>
        {heroHabit.measurement ? (
          <>
            <QInput
              testID="next-number"
              keyboardType="decimal-pad"
              placeholder={`Number (${heroHabit.measurement.unit})`}
              value={numberText}
              onChangeText={setNumberText}
            />
            <QButton
              testID={`habit-next-${heroHabit.habit.id}`}
              label="Log"
              variant="primary"
              size="lg"
              onPress={() => doLogNumber(heroHabit.habit.id)}
            />
          </>
        ) : (
          <QButton
            testID={`habit-next-${heroHabit.habit.id}`}
            label={target === "starter" ? "Do the Starter version" : "Done"}
            variant="primary"
            size="lg"
            onPress={() =>
              answersFirst(heroHabit.habit.id)
                ? router.push(`/reflect?habitId=${heroHabit.habit.id}`)
                : doLog(heroHabit.habit.id, target)
            }
          />
        )}
      </QCard>
    );
  } else {
    hero = (
      <QCard variant="tinted">
        <QText variant="label" tone="onSecondary" accessibilityRole="header">
          All done for today
        </QText>
      </QCard>
    );
  }

  const groups = groupByArea(
    areas,
    today.map((t) => ({
      ...t,
      areaId: t.habit.areaId,
      done: t.status.doneToday,
    })),
  );
  const doneCount = today.filter((t) => t.status.doneToday).length;
  return (
    <>
      {identity ? (
        <QText variant="title" accessibilityRole="header">
          {identity.text}
        </QText>
      ) : null}
      {moLine ? (
        <QCard testID="mo-line" variant="tinted" style={{ gap: spacing.xs }}>
          <QText tone="onSecondary">{moLine}</QText>
          <QButton
            testID="mo-line-dismiss"
            label="Dismiss"
            variant="ghost"
            onPress={() => setMoLine(null)}
          />
        </QCard>
      ) : null}
      {hero}
      {today.length > 0 ? (
        <QCard testID="today-habits" style={{ gap: 0, paddingVertical: spacing.sm }}>
          <View style={{ gap: spacing.xs, paddingVertical: spacing.sm }}>
            <QText testID="today-progress-label" variant="caption" tone="muted">
              {doneCount} of {today.length} done today
            </QText>
            <QProgressBar
              height={6}
              tone={doneCount === today.length ? "success" : "primary"}
              fraction={doneCount / today.length}
              label={`${doneCount} of ${today.length} Habits done today`}
            />
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          {groups.map((g, gi) => (
            <View key={g.area.id} testID={`area-${g.area.id}`}>
              {gi > 0 ? <View style={{ height: 1, backgroundColor: colors.border }} /> : null}
              <View
                accessible
                accessibilityRole="header"
                accessibilityLabel={`${g.area.name}, ${g.done} of ${g.total} done`}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  paddingVertical: spacing.sm,
                }}
              >
                <QText variant="label" tone={g.collapsed ? "muted" : "default"}>
                  {g.area.name}
                </QText>
                <QText variant="caption" tone="muted">
                  {g.collapsed ? "✓ " : ""}
                  {g.done}/{g.total}
                </QText>
              </View>
              {g.collapsed || !g.area.identityLine ? null : (
                <QText variant="caption" tone="muted" style={{ paddingBottom: spacing.sm }}>
                  {g.area.identityLine}
                </QText>
              )}
              {g.collapsed
                ? null
                : g.items.map((t, i) => {
                    const { habit, status, target } = t;
                    return (
                      <View key={habit.id}>
                        {i > 0 ? (
                          <View
                            style={{
                              height: 1,
                              backgroundColor: colors.border,
                            }}
                          />
                        ) : null}
                        <Pressable
                          testID={`habit-${habit.id}`}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: status.doneToday }}
                          accessibilityLabel={`${habit.name}, ${status.streak} day streak${status.doneToday ? ", done" : ""}`}
                          accessibilityHint="Tap to log. Long press for more options."
                          accessibilityActions={[
                            {
                              name: "starter",
                              label: t.measurement ? "Enter a number" : "Do the Starter version",
                            },
                            { name: "edit", label: "Edit" },
                            { name: "skip", label: "Skip for now" },
                          ]}
                          onAccessibilityAction={(e) => {
                            const a = e.nativeEvent.actionName;
                            if (a === "starter") {
                              if (t.measurement) router.push(`/habit/${habit.id}`);
                              else doLog(habit.id, "starter");
                            } else if (a === "edit") router.push(`/habit/${habit.id}`);
                            else if (a === "skip") skip(habit.id);
                          }}
                          disabled={status.doneToday}
                          onPress={() =>
                            t.measurement
                              ? router.push(`/habit/${habit.id}`)
                              : answersFirst(habit.id)
                                ? router.push(`/reflect?habitId=${habit.id}`)
                                : doLog(habit.id, target)
                          }
                          onLongPress={() => menu(t)}
                          style={({ pressed }) => ({
                            minHeight: minTouchTarget + spacing.sm,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: spacing.md,
                            opacity: pressed ? 0.7 : 1,
                          })}
                        >
                          <QText tone={status.doneToday ? "primary" : "muted"}>
                            {status.doneToday ? "✓" : "○"}
                          </QText>
                          <View style={{ flex: 1 }}>
                            <QText
                              style={
                                status.doneToday
                                  ? { textDecorationLine: "line-through" }
                                  : undefined
                              }
                              tone={status.doneToday ? "muted" : "default"}
                            >
                              {habit.name}
                            </QText>
                            {status.recoveryPrompt ? (
                              <QText testID={`recovery-${habit.id}`} variant="caption" tone="muted">
                                {status.recoveryPrompt}
                              </QText>
                            ) : null}
                          </View>
                          <QText tone="muted">{status.streak}d</QText>
                        </Pressable>
                      </View>
                    );
                  })}
            </View>
          ))}
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <QButton
              testID="habit-new"
              label="New Habit"
              variant="ghost"
              style={{ borderWidth: 0 }}
              onPress={() => router.push("/habit/new")}
            />
            <QButton
              testID="weekly-review-link"
              label={reviewDue ? "Weekly review is ready" : "Weekly review"}
              variant="ghost"
              style={{ borderWidth: 0 }}
              onPress={() => router.push("/weekly-review")}
            />
          </View>
        </QCard>
      ) : null}
    </>
  );
}

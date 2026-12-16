import { useEffect, useState } from "react";
import { Switch, View } from "react-native";

import { QCard, QChip, QText } from "@/components/ui";
import { togglePick, type PlanPick } from "@/lib/daily-plan";
import {
  isDailyPlanEnabled,
  loadPlan,
  savePlan,
  setDailyPlanEnabled,
} from "@/lib/daily-plan-store";
import { habitDb } from "@/lib/db/habits";
import { loadGoals } from "@/lib/goal-store";
import { dueHabits } from "@/lib/habits";
import { loadHabitLogs, loadHabits } from "@/lib/habit-store";
import { reporter } from "@/lib/log";
import { dayOf } from "@/lib/usage";
import { minTouchTarget, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

interface Option extends PlanPick {
  title: string;
}

/**
 * Settings > Optional modules: the Daily plan switch (off by default) and, when on, the picker for
 * today's top three. Today gets no extra block; the picks only reorder Next up.
 */
export function DailyPlanSettings() {
  const { colors } = useQuestTheme();
  const [on, setOn] = useState(false);
  const [options, setOptions] = useState<Option[]>([]);
  const [plan, setPlan] = useState<PlanPick[]>([]);
  const [day] = useState(() => dayOf(Date.now()));

  useEffect(() => {
    (async () => {
      const db = await habitDb();
      setOn(await isDailyPlanEnabled(db));
      setPlan(await loadPlan(db, day));
      const habits = await loadHabits(db);
      const due = dueHabits(habits, await loadHabitLogs(db), day);
      const goals = (await loadGoals(db)).filter((g) => g.status === "active");
      setOptions([
        ...due.map((h) => ({ kind: "habit" as const, id: h.id, title: h.name })),
        ...goals.flatMap((g) =>
          g.milestones
            .filter((m) => m.doneAt === null)
            .map((m) => ({
              kind: "milestone" as const,
              id: m.id,
              title: `${g.title}: ${m.title}`,
            })),
        ),
      ]);
    })().catch(reporter("daily-plan"));
  }, [day]);

  const pick = async (o: Option) => {
    const next = togglePick(plan, { kind: o.kind, id: o.id });
    setPlan(next);
    await savePlan(await habitDb(), day, next);
  };

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label" accessibilityRole="header">
        Optional modules
      </QText>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: minTouchTarget,
          gap: spacing.md,
        }}
      >
        <View style={{ flex: 1 }}>
          <QText>Daily plan</QText>
          <QText variant="caption" tone="muted">
            Pick up to three things for today. They come first in Next up.
          </QText>
        </View>
        <Switch
          testID="daily-plan-toggle"
          accessibilityLabel="Daily plan"
          value={on}
          trackColor={{ true: colors.primary }}
          onValueChange={async (v) => {
            setOn(v);
            await setDailyPlanEnabled(await habitDb(), v);
          }}
        />
      </View>
      {on ? (
        options.length === 0 ? (
          <QText variant="caption" tone="muted">
            Nothing is due today.
          </QText>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <QText variant="caption" tone="muted">
              Today's plan: {plan.length} of 3
            </QText>
            {options.map((o) => (
              <QChip
                key={`${o.kind}:${o.id}`}
                testID={`plan-pick-${o.id}`}
                label={o.title}
                selected={plan.some((p) => p.kind === o.kind && p.id === o.id)}
                onPress={() => pick(o).catch(reporter("daily-plan"))}
              />
            ))}
          </View>
        )
      ) : null}
    </QCard>
  );
}

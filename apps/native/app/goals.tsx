import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { loadAreas } from "@/lib/area-store";
import type { Area } from "@/lib/areas";
import { habitDb } from "@/lib/db/habits";
import {
  addMilestone,
  completeMilestone,
  createGoal,
  finishGoal,
  linkHabit,
  loadGoals,
  MAX_MILESTONES,
  setGoalStatus,
  unlinkHabit,
  type Goal,
} from "@/lib/goal-store";
import { loadHabits } from "@/lib/habit-store";
import { isActive, type Habit } from "@/lib/habits";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

/** Goals: create up to three active Goals, add milestones, link Habits, pause, drop or finish. */
export default function Goals() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [title, setTitle] = useState("");
  const [areaId, setAreaId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [milestone, setMilestone] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  // Mo's one line for the day, raised when a Goal is finished.
  const [moLine, setMoLine] = useState<string | null>(null);

  const load = useCallback(async () => {
    const db = await habitDb();
    setGoals(await loadGoals(db));
    const visible = (await loadAreas(db)).filter((a) => !a.hidden);
    setAreas(visible);
    setAreaId((cur) => cur ?? visible[0]?.id ?? null);
    setHabits((await loadHabits(db)).filter(isActive));
  }, []);
  useEffect(() => {
    Promise.resolve().then(load).catch(reporter("goals"));
  }, [load]);

  const act = async (fn: (db: Awaited<ReturnType<typeof habitDb>>) => Promise<unknown>) => {
    const r = (await fn(await habitDb())) as
      | { ok?: boolean; error?: string; moLine?: string | null }
      | undefined;
    setMessage(r && r.ok === false ? (r.error ?? null) : null);
    if (r?.moLine) setMoLine(r.moLine);
    await load();
  };

  const create = () =>
    act(async (db) => {
      const r = await createGoal(
        db,
        { title, areaId: areaId ?? "", targetDate: date.trim() === "" ? null : date.trim() },
        Date.now(),
      );
      if (r.ok) {
        setTitle("");
        setDate("");
      }
      return r;
    });

  const open = goals.filter((g) => g.status === "active" || g.status === "paused");
  const done = goals.filter((g) => g.status === "finished");

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Goals" }} />
      {moLine ? (
        <QCard variant="tinted">
          <QText>{moLine}</QText>
          <QButton label="Dismiss" variant="ghost" onPress={() => setMoLine(null)} />
        </QCard>
      ) : null}
      {open.length === 0 ? (
        <QText tone="muted">
          No Goals yet. A Goal is something you can finish, in small steps.
        </QText>
      ) : null}
      {open.map((g) => (
        <QCard key={g.id} testID={`goal-${g.id}`} style={{ gap: spacing.sm }}>
          <QText variant="title">{g.title}</QText>
          <QText tone="muted">
            {areas.find((a) => a.id === g.areaId)?.name ?? "Area"}
            {g.targetDate ? `, by ${g.targetDate}` : ""}
            {g.status === "paused" ? ", paused" : ""}
          </QText>
          <QText>{g.progress.label}</QText>
          {g.milestones.map((m) => (
            <View
              key={m.id}
              style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
            >
              <QText style={{ flex: 1 }}>
                {m.doneAt !== null ? "Done: " : ""}
                {m.title}
              </QText>
              {m.doneAt === null ? (
                <QButton
                  label="Done"
                  variant="secondary"
                  onPress={() => act((db) => completeMilestone(db, m.id, Date.now()))}
                />
              ) : null}
            </View>
          ))}
          {g.milestones.length < MAX_MILESTONES ? (
            <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
              <QInput
                style={{ flex: 1 }}
                placeholder="Add a milestone"
                value={milestone[g.id] ?? ""}
                onChangeText={(v) => setMilestone((c) => ({ ...c, [g.id]: v }))}
              />
              <QButton
                label="Add"
                variant="secondary"
                onPress={() =>
                  act(async (db) => {
                    const r = await addMilestone(db, g.id, milestone[g.id] ?? "", Date.now());
                    if (r.ok) setMilestone((c) => ({ ...c, [g.id]: "" }));
                    return r;
                  })
                }
              />
            </View>
          ) : null}
          {habits.length > 0 ? (
            <>
              <QText variant="label">Habits that go with this Goal</QText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {habits.map((h) => {
                  const linked = g.habitIds.includes(h.id);
                  return (
                    <QChip
                      key={h.id}
                      label={h.name}
                      selected={linked}
                      onPress={() =>
                        act((db) =>
                          linked ? unlinkHabit(db, g.id, h.id) : linkHabit(db, g.id, h.id),
                        )
                      }
                    />
                  );
                })}
              </View>
            </>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <QButton label="Finish" onPress={() => act((db) => finishGoal(db, g.id, Date.now()))} />
            <QButton
              label={g.status === "paused" ? "Resume" : "Pause"}
              variant="secondary"
              onPress={() =>
                act((db) =>
                  setGoalStatus(db, g.id, g.status === "paused" ? "active" : "paused", Date.now()),
                )
              }
            />
            <QButton
              label="Drop"
              variant="ghost"
              onPress={() => act((db) => setGoalStatus(db, g.id, "dropped", Date.now()))}
            />
          </View>
        </QCard>
      ))}

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          New Goal
        </QText>
        <QInput testID="goal-title" placeholder="Goal" value={title} onChangeText={setTitle} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {areas.map((a) => (
            <QChip
              key={a.id}
              label={a.name}
              selected={areaId === a.id}
              onPress={() => setAreaId(a.id)}
            />
          ))}
        </View>
        <QInput
          testID="goal-date"
          placeholder="Target date (optional), like 2026-12-31"
          value={date}
          onChangeText={setDate}
        />
        <QButton testID="goal-add" label="Add Goal" onPress={create} />
        {message ? <QText tone="muted">{message}</QText> : null}
      </QCard>

      {done.length > 0 ? (
        <QCard style={{ gap: spacing.xs }}>
          <QText variant="title">Finished</QText>
          {done.map((g) => (
            <QText key={g.id}>{g.title}</QText>
          ))}
        </QCard>
      ) : null}
    </QScreen>
  );
}

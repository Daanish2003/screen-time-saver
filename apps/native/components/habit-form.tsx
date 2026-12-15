import { useState } from "react";
import { View } from "react-native";

import { QButton, QChip, QInput, QText } from "@/components/ui";
import { DEFAULT_AREA_ID, type Area } from "@/lib/areas";
import type { Habit, HabitCue } from "@/lib/habits";
import { WEEKDAY_NAMES } from "@/lib/schedules";
import { spacing } from "@/theme";

const CUE_KINDS: { kind: HabitCue["kind"]; label: string }[] = [
  { kind: "time", label: "At a time" },
  { kind: "place", label: "At a place" },
  { kind: "after", label: "After another Habit" },
  { kind: "none", label: "No Cue" },
];

export interface HabitFormValues {
  name: string;
  cue: HabitCue;
  starter: string;
  full: string;
  activeDays: string;
  reward: string;
  /** Only set when the form offers an Area picker (new Habits). */
  areaId?: string;
}

/** Name, Cue, Starter version, optional reward and days; shared by New Habit and edit. */
export function HabitForm({
  initial,
  others,
  areas,
  submitLabel,
  error,
  onSubmit,
}: {
  initial?: Habit;
  /** Active Habits a new Habit can go "after". */
  others: Habit[];
  /** Visible Areas to pick from; leave out to hide the picker (editing moves Areas elsewhere). */
  areas?: Area[];
  submitLabel: string;
  error: string | null;
  onSubmit: (v: HabitFormValues) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [cue, setCue] = useState<HabitCue>(initial?.cue ?? { kind: "time", time: "07:00" });
  const [starter, setStarter] = useState(initial?.starter ?? "");
  const [full, setFull] = useState(initial?.full ?? "");
  const [days, setDays] = useState(initial?.activeDays ?? "1234567");
  const [reward, setReward] = useState(initial?.reward ?? "");
  const [areaId, setAreaId] = useState<string>(DEFAULT_AREA_ID);

  const toggleDay = (n: number) => {
    const d = String(n);
    setDays((cur) => (cur.includes(d) ? cur.replace(d, "") : [...cur, d].sort().join("")));
  };
  const pickKind = (kind: HabitCue["kind"]) =>
    setCue(
      kind === "time"
        ? { kind, time: "07:00" }
        : kind === "place"
          ? { kind, place: "" }
          : kind === "after"
            ? { kind, habitId: others[0]?.id ?? "" }
            : { kind: "none" },
    );

  return (
    <View style={{ gap: spacing.md }}>
      {areas && areas.length > 0 ? (
        <>
          <QText variant="label">Area</QText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {areas.map((a) => (
              <QChip
                key={a.id}
                testID={`habit-area-${a.id}`}
                label={a.name}
                selected={areaId === a.id}
                onPress={() => setAreaId(a.id)}
              />
            ))}
          </View>
        </>
      ) : null}
      <QText variant="label">Habit name</QText>
      <QInput
        testID="habit-name"
        placeholder="e.g. Go for a run"
        value={name}
        onChangeText={setName}
      />

      <QText variant="label">Cue: when will you do it?</QText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {CUE_KINDS.map((k) => (
          <QChip
            key={k.kind}
            label={k.label}
            selected={cue.kind === k.kind}
            disabled={k.kind === "after" && others.length === 0}
            onPress={() => pickKind(k.kind)}
          />
        ))}
      </View>
      {cue.kind === "time" ? (
        <QInput
          placeholder="Time, 24h like 07:00"
          value={cue.time}
          onChangeText={(time) => setCue({ kind: "time", time })}
        />
      ) : null}
      {cue.kind === "place" ? (
        <QInput
          placeholder="Place, like the kitchen"
          value={cue.place}
          onChangeText={(place) => setCue({ kind: "place", place })}
        />
      ) : null}
      {cue.kind === "after" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {others.map((h) => (
            <QChip
              key={h.id}
              label={`After ${h.name}`}
              selected={cue.habitId === h.id}
              onPress={() => setCue({ kind: "after", habitId: h.id })}
            />
          ))}
        </View>
      ) : null}

      <QText variant="label">Starter version: something you can do in 2 minutes</QText>
      <QInput
        testID="habit-starter"
        placeholder="e.g. Put on my running shoes"
        value={starter}
        onChangeText={setStarter}
      />
      <QText variant="label">Full version (optional)</QText>
      <QInput placeholder="e.g. Run for 30 minutes" value={full} onChangeText={setFull} />

      <QText variant="label">Days</QText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {WEEKDAY_NAMES.map((label, i) => (
          <QChip
            key={label}
            label={label}
            selected={days.includes(String(i + 1))}
            onPress={() => toggleDay(i + 1)}
          />
        ))}
      </View>

      <QText variant="label">Reward (optional)</QText>
      <QInput placeholder="e.g. A good coffee after" value={reward} onChangeText={setReward} />

      {error ? (
        <QText testID="habit-error" accessibilityRole="alert">
          {error}
        </QText>
      ) : null}
      <QButton
        testID="habit-save"
        label={submitLabel}
        onPress={() =>
          onSubmit({
            name,
            cue,
            starter,
            full,
            activeDays: days,
            reward,
            ...(areas ? { areaId } : {}),
          })
        }
      />
    </View>
  );
}

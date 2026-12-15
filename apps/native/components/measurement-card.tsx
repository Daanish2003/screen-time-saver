import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import {
  loadMeasurementEntries,
  loadMeasurements,
  logMeasurement,
  removeMeasurement,
  setMeasurement,
} from "@/lib/measurement-store";
import {
  BACKFILL_DAYS,
  type Measurement,
  type MeasurementCadence,
  type MeasurementDirection,
  type MeasurementEntry,
} from "@/lib/measurements";
import { addDays } from "@/lib/progress";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

const DIRECTIONS: MeasurementDirection[] = ["up", "down", "maintain"];
const CADENCES: MeasurementCadence[] = ["daily", "weekly"];

/** A Habit's one number: add, edit or remove it, and log or fix today and the last 7 days. */
export function MeasurementCard({ habitId }: { habitId: string }) {
  const [m, setM] = useState<Measurement | null>(null);
  const [entries, setEntries] = useState<MeasurementEntry[]>([]);
  const [editing, setEditing] = useState(false);
  const [unit, setUnit] = useState("");
  const [cadence, setCadence] = useState<MeasurementCadence>("daily");
  const [direction, setDirection] = useState<MeasurementDirection>("up");
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [today] = useState(() => dayOf(Date.now()));
  const [day, setDay] = useState(today);
  const [value, setValue] = useState("");

  const reload = useCallback(async () => {
    const db = await habitDb();
    setM(
      (await loadMeasurements(db)).find((x) => x.habitId === habitId) ?? null,
    );
    setEntries(
      (await loadMeasurementEntries(db)).filter((e) => e.habitId === habitId),
    );
  }, [habitId]);
  useEffect(() => {
    reload().catch(reporter("measurement"));
  }, [reload]);

  const startEdit = () => {
    setUnit(m?.unit ?? "");
    setCadence(m?.cadence ?? "daily");
    setDirection(m?.direction ?? "up");
    setTarget(m?.target != null ? String(m.target) : "");
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    const t = target.trim() === "" ? null : Number(target.replace(",", "."));
    const r = await setMeasurement(
      await habitDb(),
      habitId,
      {
        unit,
        cadence,
        direction,
        target: t === null || Number.isNaN(t) ? Number.NaN : t,
      },
      Date.now(),
    );
    if (r.ok) {
      setEditing(false);
      await reload();
    } else setError(r.error);
  };

  const days = Array.from({ length: BACKFILL_DAYS + 1 }, (_, i) =>
    addDays(today, i - BACKFILL_DAYS),
  );
  const logIt = async () => {
    const n = Number(value.replace(",", "."));
    if (value.trim() === "" || !Number.isFinite(n))
      return setError("Enter a number.");
    setError(null);
    await logMeasurement(await habitDb(), habitId, n, day, Date.now());
    setValue("");
    await reload();
  };

  if (editing || !m) {
    return (
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="label">Number</QText>
        {!editing ? (
          <QButton
            testID="measurement-add"
            label="Track a number"
            variant="secondary"
            onPress={startEdit}
          />
        ) : (
          <>
            <QInput
              testID="measurement-unit"
              placeholder="Unit (kg, words, pages)"
              value={unit}
              onChangeText={setUnit}
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {CADENCES.map((c) => (
                <QChip
                  key={c}
                  label={c}
                  selected={c === cadence}
                  onPress={() => setCadence(c)}
                />
              ))}
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {DIRECTIONS.map((d) => (
                <QChip
                  key={d}
                  label={d}
                  selected={d === direction}
                  onPress={() => setDirection(d)}
                />
              ))}
            </View>
            <QInput
              testID="measurement-target"
              keyboardType="decimal-pad"
              placeholder="Target (optional)"
              value={target}
              onChangeText={setTarget}
            />
            {error ? <QText tone="danger">{error}</QText> : null}
            <QButton
              testID="measurement-save"
              label="Save number"
              onPress={save}
            />
            <QButton
              label="Cancel"
              variant="ghost"
              onPress={() => setEditing(false)}
            />
          </>
        )}
      </QCard>
    );
  }

  const last = entries[entries.length - 1];
  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">
        Number: {m.unit}, {m.cadence}
        {m.target !== null ? `, target ${m.target}` : ""}
      </QText>
      {last ? (
        <QText tone="muted">
          Last: {last.value} {m.unit} on {last.day}
        </QText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {days.map((d) => (
          <QChip
            key={d}
            testID={`measurement-day-${d}`}
            label={d === today ? "Today" : d.slice(5)}
            selected={d === day}
            onPress={() => setDay(d)}
          />
        ))}
      </View>
      <QInput
        testID="measurement-value"
        keyboardType="decimal-pad"
        placeholder={`Number (${m.unit})`}
        value={value}
        onChangeText={setValue}
      />
      {error ? <QText tone="danger">{error}</QText> : null}
      <QButton
        testID="measurement-log"
        label="Log"
        onPress={() => logIt().catch(reporter("measurement"))}
      />
      <View style={{ flexDirection: "row" }}>
        <QButton label="Edit number" variant="ghost" onPress={startEdit} />
        <QButton
          testID="measurement-remove"
          label="Remove number"
          variant="ghost"
          onPress={async () => {
            await removeMeasurement(await habitDb(), habitId);
            await reload();
          }}
        />
      </View>
    </QCard>
  );
}

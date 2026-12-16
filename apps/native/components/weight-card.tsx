import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QText } from "@/components/ui";
import {
  clearWeightTarget,
  loadBodyProfile,
  saveBodyProfile,
  setWeightTarget,
  type BodyProfile,
} from "@/lib/body-store";
import { useOnDataChanged } from "@/lib/data-events";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { loadMeasurementEntries, loadMeasurements } from "@/lib/measurement-store";
import {
  ewmaTrend,
  NOT_A_MEDICAL_DEVICE,
  paceNote,
  weeklyChangeKg,
  type WeightUnit,
} from "@/lib/weight";
import { spacing } from "@/theme";

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** Weigh-in view: the trend by default, raw numbers one tap away, an optional adult-only target. */
export function WeightCard({ habitId }: { habitId: string }) {
  const [isWeight, setIsWeight] = useState(false);
  const [unit, setUnit] = useState<WeightUnit>("kg");
  const [target, setTarget] = useState<number | null>(null);
  const [entries, setEntries] = useState<{ day: string; value: number }[]>([]);
  const [profile, setProfile] = useState<BodyProfile>({ adult: false, heightCm: null });
  const [showRaw, setShowRaw] = useState(false);
  const [editing, setEditing] = useState(false);
  const [targetText, setTargetText] = useState("");
  const [heightText, setHeightText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const db = await habitDb();
    const m = (await loadMeasurements(db)).find((x) => x.habitId === habitId);
    setIsWeight(m?.unit === "kg" || m?.unit === "lb");
    if (m) {
      setUnit(m.unit === "lb" ? "lb" : "kg");
      setTarget(m.target);
    }
    setEntries(
      (await loadMeasurementEntries(db))
        .filter((e) => e.habitId === habitId)
        .map((e) => ({ day: e.day, value: e.value })),
    );
    const p = await loadBodyProfile(db);
    setProfile(p);
    setHeightText(p.heightCm ? String(p.heightCm) : "");
  }, [habitId]);
  useEffect(() => {
    Promise.resolve().then(reload).catch(reporter("weight"));
  }, [reload]);

  useOnDataChanged(() => {
    reload().catch(reporter("weight"));
  });

  if (!isWeight) return null;
  const points = ewmaTrend(entries);
  const latest = points[points.length - 1];
  const note = paceNote(weeklyChangeKg(entries, unit));

  const saveTarget = async () => {
    const db = await habitDb();
    await saveBodyProfile(db, profile);
    const n = Number(targetText.replace(",", "."));
    const r = await setWeightTarget(db, habitId, n, Date.now());
    if (r.ok) {
      setError(null);
      setEditing(false);
      await reload();
    } else setError(r.error);
  };

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label">Trend</QText>
      {latest ? (
        <>
          <QText variant="title" testID="weight-trend">
            {fmt(latest.trend)} {unit}
          </QText>
          <QText tone="muted">
            A smoothed line, so a single day does not matter. Days you skip leave it unchanged.
          </QText>
        </>
      ) : (
        <QText tone="muted">Log your first weigh-in to see your trend.</QText>
      )}
      {note ? <QText tone="muted">{note}</QText> : null}
      {points.length > 0 ? (
        <QButton
          testID="weight-raw-toggle"
          label={showRaw ? "Hide raw numbers" : "Show raw numbers"}
          variant="ghost"
          onPress={() => setShowRaw((s) => !s)}
        />
      ) : null}
      {showRaw
        ? [...points].reverse().map((p) => (
            <QText key={p.day} testID={`weight-raw-${p.day}`}>
              {p.day}: {fmt(p.raw)} {unit}
            </QText>
          ))
        : null}

      <QText variant="label">Target weight (optional)</QText>
      {target !== null && !editing ? (
        <QText>
          {fmt(target)} {unit}
        </QText>
      ) : null}
      {!editing ? (
        <View style={{ flexDirection: "row" }}>
          <QButton
            testID="weight-target-edit"
            label={target === null ? "Set a target" : "Change target"}
            variant="ghost"
            onPress={() => {
              setTargetText(target !== null ? String(target) : "");
              setError(null);
              setEditing(true);
            }}
          />
          {target !== null ? (
            <QButton
              label="Remove target"
              variant="ghost"
              onPress={async () => {
                await clearWeightTarget(await habitDb(), habitId, Date.now());
                await reload();
              }}
            />
          ) : null}
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <QChip
              testID="weight-adult"
              label="I am 18 or older"
              selected={profile.adult}
              onPress={() => setProfile((p) => ({ ...p, adult: !p.adult }))}
            />
          </View>
          <QInput
            testID="weight-height"
            keyboardType="decimal-pad"
            placeholder="Height (cm)"
            value={heightText}
            onChangeText={(t) => {
              setHeightText(t);
              const h = Number(t.replace(",", "."));
              setProfile((p) => ({ ...p, heightCm: Number.isFinite(h) && h > 0 ? h : null }));
            }}
          />
          <QInput
            testID="weight-target"
            keyboardType="decimal-pad"
            placeholder={`Target (${unit})`}
            value={targetText}
            onChangeText={setTargetText}
          />
          {error ? <QText tone="muted">{error}</QText> : null}
          <QButton
            testID="weight-target-save"
            label="Save target"
            onPress={() => saveTarget().catch(reporter("weight"))}
          />
          <QButton label="Cancel" variant="ghost" onPress={() => setEditing(false)} />
        </>
      )}
      <QText tone="muted">{NOT_A_MEDICAL_DEVICE}</QText>
    </QCard>
  );
}

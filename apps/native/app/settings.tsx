import { useFocusEffect } from "expo-router";
import { Card } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";

import { runHealthCheck } from "@/lib/health-runtime";
import { drainPausePeriods, recordPauseStart } from "@/lib/db/schedules";
import { loadSettings, saveSettings } from "@/lib/db/settings";
import { parsePause, type PauseState } from "@/lib/schedules";
import { DEFAULT_SETTINGS, RANGES, adjust, type NumericKey, type Settings } from "@/lib/settings";

import Blocker from "../modules/blocker";
import { reporter } from "@/lib/log";

const STEPPERS: { key: NumericKey; label: string; unit: string }[] = [
  { key: "passMinutes", label: "Pass length", unit: "min" },
  { key: "dailyCap", label: "Passes per app per day", unit: "" },
  { key: "countdownSeconds", label: "Countdown before Continue", unit: "s" },
];

const NUDGE_STEPPERS: { key: NumericKey; label: string; unit: string }[] = [
  { key: "nudgeContinuousMinutes", label: "Nudge after continuous use", unit: "min" },
  { key: "nudgeOpensPerHour", label: "Nudge after opens in an hour", unit: "" },
];

function Stepper(props: {
  k: NumericKey;
  label: string;
  unit: string;
  value: number;
  onChange: (delta: number) => void;
}) {
  const { min, max } = RANGES[props.k];
  const btn = (sign: "-" | "+", delta: number, disabled: boolean) => (
    <Pressable
      testID={`${props.k}-${sign === "-" ? "dec" : "inc"}`}
      accessibilityLabel={`${sign === "-" ? "Decrease" : "Increase"} ${props.label}`}
      disabled={disabled}
      onPress={() => props.onChange(delta)}
      className={`h-10 w-10 items-center justify-center rounded-full bg-surface ${disabled ? "opacity-30" : ""}`}
    >
      <Text className="text-xl text-foreground">{sign === "-" ? "−" : "+"}</Text>
    </Pressable>
  );
  return (
    <View className="flex-row items-center justify-between py-1">
      <Text className="flex-1 text-foreground">{props.label}</Text>
      {btn("-", -1, props.value <= min)}
      <Text testID={`${props.k}-value`} className="w-16 text-center text-foreground">
        {props.value}
        {props.unit ? ` ${props.unit}` : ""}
      </Text>
      {btn("+", 1, props.value >= max)}
    </View>
  );
}

function Toggle(props: {
  id: string;
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View className="flex-row items-center justify-between py-1">
      <View className="flex-1 pr-3">
        <Text className="text-foreground">{props.label}</Text>
        {props.hint ? <Text className="text-xs text-muted">{props.hint}</Text> : null}
      </View>
      <Switch testID={props.id} value={props.value} onValueChange={props.onChange} />
    </View>
  );
}

export default function SettingsScreen() {
  const [status, setStatus] = useState({ off: false, beat: null as number | null });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [pause, setPause] = useState<PauseState | null>(null);
  const [pauseNote, setPauseNote] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setStatus({ off: runHealthCheck().blockingOff, beat: Blocker.getHeartbeat() });
      setPause(parsePause(Blocker.getPause()));
      loadSettings().then(setSettings).catch(reporter("settings"));
    }, []),
  );

  const update = (next: Settings) => {
    setSettings(next);
    saveSettings(next).then(setSettings).catch(reporter("settings"));
  };
  const step = (key: NumericKey) => (delta: number) => update(adjust(settings, key, delta));

  const togglePause = async (on: boolean) => {
    if (on) {
      const ok = Blocker.startPause(null);
      setPauseNote(ok ? null : "Pause is not available during a Focus Session or Beast Mode.");
      const started = parsePause(Blocker.getPause());
      if (ok && started) await recordPauseStart(started.startMillis).catch(reporter("settings"));
    } else {
      Blocker.endPause();
      await drainPausePeriods().catch(reporter("settings"));
    }
    setPause(parsePause(Blocker.getPause()));
  };

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="p-6 gap-4">
      <Card variant="secondary" className="p-4" testID="settings-status">
        <Card.Title>Blocking status</Card.Title>
        <Text testID="settings-blocking" className="text-foreground">
          {status.off ? "Off" : "On"}
        </Text>
        <Text testID="settings-heartbeat" className="text-muted">
          Last heartbeat: {status.beat ? new Date(status.beat).toLocaleTimeString() : "never"}
        </Text>
      </Card>

      <Card variant="secondary" className="p-4 gap-1">
        <Card.Title>Passes</Card.Title>
        {STEPPERS.map((s) => (
          <Stepper
            key={s.key}
            k={s.key}
            label={s.label}
            unit={s.unit}
            value={settings[s.key]}
            onChange={step(s.key)}
          />
        ))}
      </Card>

      <Card variant="secondary" className="p-4 gap-1">
        <Card.Title>Nudges</Card.Title>
        <Toggle
          id="nudges-toggle"
          label="Nudges"
          hint="A gentle prompt when use of a Block runs long or repeats."
          value={settings.nudgesEnabled}
          onChange={(v) => update({ ...settings, nudgesEnabled: v })}
        />
        {NUDGE_STEPPERS.map((s) => (
          <Stepper
            key={s.key}
            k={s.key}
            label={s.label}
            unit={s.unit}
            value={settings[s.key]}
            onChange={step(s.key)}
          />
        ))}
      </Card>

      <Card variant="secondary" className="p-4 gap-1">
        <Card.Title>Pause and reports</Card.Title>
        <Toggle
          id="pause-toggle"
          label="Pause mode"
          hint="Suspends blocks, Limits, Schedules and Nudges until you resume."
          value={pause !== null}
          onChange={togglePause}
        />
        {pauseNote ? <Text className="text-danger">{pauseNote}</Text> : null}
        <Toggle
          id="sunday-report-toggle"
          label="Sunday report"
          hint="A weekly summary notification on Sunday evening."
          value={settings.sundayReportEnabled}
          onChange={(v) => update({ ...settings, sundayReportEnabled: v })}
        />
      </Card>
    </ScrollView>
  );
}

import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Switch, View } from "react-native";

import { AreaSettings } from "@/components/area-settings";
import { DailyPlanSettings } from "@/components/daily-plan-settings";
import { DataTransfer } from "@/components/data-transfer";
import { JournalSettings } from "@/components/journal-settings";
import { QCard, QLinkRow, QScreen, QText } from "@/components/ui";
import { loadSettings, saveSettings } from "@/lib/db/settings";
import { runHealthCheck } from "@/lib/health-runtime";
import { reporter } from "@/lib/log";
import { DEFAULT_SETTINGS, RANGES, adjust, type NumericKey, type Settings } from "@/lib/settings";
import { formatMinutes } from "@/lib/usage";
import { minTouchTarget, radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../modules/blocker";

type StepperDef = { key: NumericKey; label: string; unit: string; step?: number };

const STEPPERS: StepperDef[] = [
  { key: "passMinutes", label: "Pass length", unit: "min" },
  { key: "dailyCap", label: "Passes per app per day", unit: "" },
  { key: "countdownSeconds", label: "Countdown before Continue", unit: "s" },
];

const NUDGE_STEPPERS: StepperDef[] = [
  { key: "nudgeContinuousMinutes", label: "Nudge after continuous use", unit: "min" },
  { key: "nudgeOpensPerHour", label: "Nudge after opens in an hour", unit: "" },
];

function Stepper(props: {
  def: StepperDef;
  value: number;
  onChange: (delta: number) => void;
  format?: (v: number) => string;
}) {
  const { colors } = useQuestTheme();
  const { key, label, unit, step = 1 } = props.def;
  const { min, max } = RANGES[key];
  const btn = (sign: "-" | "+", disabled: boolean) => (
    <Pressable
      testID={`${key}-${sign === "-" ? "dec" : "inc"}`}
      accessibilityRole="button"
      accessibilityLabel={`${sign === "-" ? "Decrease" : "Increase"} ${label}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => props.onChange(sign === "-" ? -step : step)}
      style={{
        width: minTouchTarget,
        height: minTouchTarget,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceMuted,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <QText variant="title">{sign === "-" ? "−" : "+"}</QText>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <QText style={{ flex: 1 }}>{label}</QText>
      {btn("-", props.value <= min)}
      <QText
        testID={`${key}-value`}
        accessibilityLiveRegion="polite"
        style={{ minWidth: 64, textAlign: "center" }}
      >
        {props.format ? props.format(props.value) : `${props.value}${unit ? ` ${unit}` : ""}`}
      </QText>
      {btn("+", props.value >= max)}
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
  const { colors } = useQuestTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <View style={{ flex: 1 }}>
        <QText>{props.label}</QText>
        {props.hint ? (
          <QText variant="caption" tone="muted">
            {props.hint}
          </QText>
        ) : null}
      </View>
      <Switch
        testID={props.id}
        accessibilityLabel={props.label}
        value={props.value}
        onValueChange={props.onChange}
        trackColor={{ false: colors.surfaceMuted, true: colors.success }}
        thumbColor={colors.surface}
        style={{ minHeight: minTouchTarget }}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const [status, setStatus] = useState({ off: false, beat: null as number | null });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useFocusEffect(
    useCallback(() => {
      setStatus({ off: runHealthCheck().blockingOff, beat: Blocker.getHeartbeat() });
      loadSettings().then(setSettings).catch(reporter("settings"));
    }, []),
  );

  const update = (next: Settings) => {
    setSettings(next);
    saveSettings(next).then(setSettings).catch(reporter("settings"));
  };
  const step = (key: NumericKey) => (delta: number) => update(adjust(settings, key, delta));

  return (
    <QScreen pushed>
      <QCard testID="settings-status" style={{ gap: spacing.xs }}>
        <QText variant="title" accessibilityRole="header">
          Blocking status
        </QText>
        <QText testID="settings-blocking">{status.off ? "Off" : "On"}</QText>
        <QText testID="settings-heartbeat" tone="muted">
          Last check-in: {status.beat ? new Date(status.beat).toLocaleTimeString() : "never"}
        </QText>
        <QText variant="caption" tone="muted">
          The blocking service checks in every few seconds while it is running.
        </QText>
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Screen-time goal
        </QText>
        <Stepper
          def={{ key: "dailyGoalMinutes", label: "Daily goal", unit: "", step: 15 }}
          value={settings.dailyGoalMinutes}
          format={(v) => formatMinutes(v)}
          onChange={step("dailyGoalMinutes")}
        />
        <QText variant="caption" tone="muted">
          Shown on Progress. Stay under it to keep your Streak.
        </QText>
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Passes
        </QText>
        <QText variant="caption" tone="muted">
          A Pass is a short, time-boxed way into a blocked app, earned at the block screen.
        </QText>
        {STEPPERS.map((s) => (
          <Stepper key={s.key} def={s} value={settings[s.key]} onChange={step(s.key)} />
        ))}
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Nudges
        </QText>
        <Toggle
          id="nudges-toggle"
          label="Nudges"
          hint="A gentle prompt when use of a blocked app runs long or repeats."
          value={settings.nudgesEnabled}
          onChange={(v) => update({ ...settings, nudgesEnabled: v })}
        />
        {NUDGE_STEPPERS.map((s) => (
          <Stepper key={s.key} def={s} value={settings[s.key]} onChange={step(s.key)} />
        ))}
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Reports
        </QText>
        <Toggle
          id="sunday-report-toggle"
          label="Sunday report"
          hint="A weekly summary notification on Sunday evening."
          value={settings.sundayReportEnabled}
          onChange={(v) => update({ ...settings, sundayReportEnabled: v })}
        />
      </QCard>

      <AreaSettings />

      <DailyPlanSettings />

      <JournalSettings />

      <DataTransfer
        onImported={() => loadSettings().then(setSettings).catch(reporter("settings"))}
      />

      <QCard>
        <QLinkRow
          testID="link-onboarding"
          label="Permissions setup"
          hint="Re-run the setup that lets Stillquest block apps."
          onPress={() => router.push("/onboarding")}
        />
      </QCard>
    </QScreen>
  );
}

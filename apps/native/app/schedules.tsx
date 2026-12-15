import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Switch, View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { spacing } from "@/theme";

import { bedtimePreset } from "@/lib/bedtime";
import { loadRules } from "@/lib/db/rules";
import {
  addSchedule,
  drainPausePeriods,
  deleteSchedule,
  loadSchedules,
  setScheduleEnabled,
} from "@/lib/db/schedules";
import { loadInstalledApps, type InstalledApp } from "@/lib/installed-apps";
import {
  describeSchedule,
  parseMinute,
  parsePause,
  type PauseState,
  type ScheduleRow,
} from "@/lib/schedules";
import type { Group } from "@/lib/groups";

import Blocker from "../modules/blocker";
import { reporter } from "@/lib/log";

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Schedules() {
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [active, setActive] = useState<string[]>([]);
  const [pause, setPause] = useState<PauseState | null>(null);

  const [form, setForm] = useState(false);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [mode, setMode] = useState<"FOCUS" | "BEAST">("FOCUS");
  const [target, setTarget] = useState<{ pkg: string | null; groupId: string | null } | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const poll = useCallback(() => {
    setActive(Blocker.getActiveScheduleIds());
    setPause(parsePause(Blocker.getPause()));
    drainPausePeriods().catch(reporter("schedules"));
  }, []);

  const refresh = useCallback(async () => {
    setSchedules(await loadSchedules());
    const r = await loadRules();
    setGroups(r.groups);
    setLabels(Object.fromEntries(r.blocklist.map((b) => [b.pkg, b.label ?? b.pkg])));
    poll();
  }, [poll]);

  useFocusEffect(
    useCallback(() => {
      try {
        setInstalled(loadInstalledApps());
      } catch {
        // search stays empty
      }
      refresh().catch(reporter("schedules"));
    }, [refresh]),
  );

  // The active-now badge and the Pause state follow the clock while the screen is open.
  useEffect(() => {
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, [poll]);

  const targetName = (t: { pkg: string | null; groupId: string | null }) =>
    t.groupId
      ? `Group: ${groups.find((g) => g.id === t.groupId)?.name ?? "?"}`
      : (installed.find((a) => a.pkg === t.pkg)?.label ?? labels[t.pkg ?? ""] ?? t.pkg ?? "?");

  const startMin = parseMinute(start);
  const endMin = parseMinute(end);
  const canSave =
    !!target && days.length > 0 && startMin !== null && endMin !== null && startMin !== endMin;

  const startBedtime = async () => {
    const r = await loadRules();
    for (const input of bedtimePreset(r.blocklist).schedules) await addSchedule(input);
    await refresh();
  };

  const save = async () => {
    if (!target || startMin === null || endMin === null || !canSave) return;
    try {
      await addSchedule({ days, startMin, endMin, mode, ...target });
    } catch (e) {
      setError(String(e));
      return;
    }
    setError(null);
    setForm(false);
    setTarget(null);
    setQuery("");
    await refresh();
  };

  const matches = installed
    .filter((a) => query.length > 0 && a.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 5);

  const chip = (testID: string, label: string, selected: boolean, onPress: () => void) => (
    <QChip testID={testID} label={label} selected={selected} onPress={onPress} />
  );

  return (
    <QScreen pushed>
      <QCard style={{ gap: spacing.md }}>
        <View
          style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
        >
          <QText variant="title" accessibilityRole="header">
            Schedules ({schedules.length})
          </QText>
          <QButton
            testID="add-schedule"
            label={form ? "Cancel" : "+ Add schedule"}
            variant="ghost"
            onPress={() => setForm((f) => !f)}
          />
        </View>
        <QText variant="caption" tone="muted">
          A Schedule blocks an app or Group completely during set days and times.
        </QText>
        <QButton
          testID="bedtime-preset"
          label="Bedtime wind-down"
          variant="secondary"
          onPress={startBedtime}
        />
        {schedules.length === 0 && !form && (
          <QText tone="muted">No Schedules. Block a Group or app on set days and times.</QText>
        )}
        {schedules.map((s) => {
          const isActive = active.includes(s.id);
          return (
            <View key={s.id} testID={`schedule-${s.id}`} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <QText variant="label" style={{ flex: 1 }} numberOfLines={1}>
                  {targetName(s)}
                </QText>
                {isActive && <QText tone="primary">{pause ? "Paused" : "Active now"}</QText>}
                <Switch
                  testID={`schedule-switch-${s.id}`}
                  accessibilityLabel={`${targetName(s)} schedule`}
                  value={s.enabled}
                  disabled={s.mode === "BEAST" && isActive}
                  onValueChange={async (v) => {
                    await setScheduleEnabled(s.id, v);
                    await refresh();
                  }}
                />
              </View>
              <QText tone="muted">
                {describeSchedule(s)} · {s.mode === "BEAST" ? "Beast Mode" : "Focus Session"}
              </QText>
              {s.mode === "BEAST" && isActive ? (
                <QText tone="muted">Beast Mode is on until this window closes.</QText>
              ) : (
                <Pressable
                  testID={`delete-schedule-${s.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${targetName(s)} schedule`}
                  style={{ minHeight: 48, justifyContent: "center" }}
                  onPress={async () => {
                    await deleteSchedule(s.id);
                    await refresh();
                  }}
                >
                  <QText tone="danger">Remove</QText>
                </Pressable>
              )}
            </View>
          );
        })}

        {form && (
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {DAY_LETTERS.map((letter, i) => {
                const d = i + 1;
                const on = days.includes(d);
                return (
                  <QChip
                    key={d}
                    testID={`schedule-day-${DAY_NAMES[i]}`}
                    label={letter}
                    accessibilityLabel={DAY_NAMES[i]}
                    selected={on}
                    onPress={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                  />
                );
              })}
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <QInput
                testID="schedule-start"
                value={start}
                onChangeText={setStart}
                placeholder="From 09:00"
                style={{ flex: 1 }}
              />
              <QInput
                testID="schedule-end"
                value={end}
                onChangeText={setEnd}
                placeholder="To 17:00"
                style={{ flex: 1 }}
              />
            </View>
            {startMin !== null && endMin !== null && endMin < startMin && (
              <QText tone="muted">Ends the next day.</QText>
            )}
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              {(["FOCUS", "BEAST"] as const).map((m) => (
                <View key={m}>
                  {chip(
                    `schedule-mode-${m}`,
                    m === "FOCUS" ? "Focus Session" : "Beast Mode",
                    mode === m,
                    () => setMode(m),
                  )}
                </View>
              ))}
            </View>
            {mode === "BEAST" && (
              <QText tone="muted">
                Beast Mode has no early end: you cannot pause or leave until the window closes.
              </QText>
            )}
            <QText tone="muted">
              For {target ? targetName(target) : "(pick a Group or search an app)"}
            </QText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {groups.map((g) => (
                <View key={g.id}>
                  {chip(`schedule-target-group-${g.name}`, g.name, target?.groupId === g.id, () =>
                    setTarget({ pkg: null, groupId: g.id }),
                  )}
                </View>
              ))}
            </View>
            <QInput
              testID="schedule-app-search"
              value={query}
              onChangeText={setQuery}
              placeholder="Search an app"
            />
            {matches.map((a) => (
              <Pressable
                key={a.pkg}
                testID={`schedule-target-${a.pkg}`}
                accessibilityRole="button"
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() => setTarget({ pkg: a.pkg, groupId: null })}
              >
                <QText>{a.label}</QText>
              </Pressable>
            ))}
            <QButton
              testID="save-schedule"
              label="Save schedule"
              disabled={!canSave}
              onPress={save}
            />
            {error && <QText tone="danger">{error}</QText>}
          </View>
        )}
      </QCard>
    </QScreen>
  );
}

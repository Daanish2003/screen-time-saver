import { useFocusEffect } from "expo-router";
import { Button, Card, Chip } from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";

import { bedtimePreset } from "@/lib/bedtime";
import { loadRules } from "@/lib/db/rules";
import {
  addSchedule,
  drainPausePeriods,
  recordPauseStart,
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
  const [pauseNote, setPauseNote] = useState<string | null>(null);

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

  const startPause = async (untilMillis: number | null) => {
    const ok = Blocker.startPause(untilMillis);
    setPauseNote(ok ? null : "Pause is not available during a Focus Session or Beast Mode.");
    const started = parsePause(Blocker.getPause());
    if (ok && started) await recordPauseStart(started.startMillis).catch(reporter("schedules"));
    poll();
  };
  const endPause = async () => {
    Blocker.endPause();
    poll();
    await drainPausePeriods().catch(reporter("schedules"));
  };

  const matches = installed
    .filter((a) => query.length > 0 && a.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 5);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      className="flex-1 bg-background"
      contentContainerClassName="p-6 gap-4"
    >
      <Card variant="secondary" className="p-4 gap-2">
        <Card.Title>Pause mode</Card.Title>
        {pause ? (
          <>
            <Text testID="pause-status" className="text-foreground">
              Paused since {new Date(pause.startMillis).toLocaleString()}
              {pause.untilMillis ? `, until ${new Date(pause.untilMillis).toLocaleString()}` : ""}.
              Blocks, Limits, Schedules and Nudges are off.
            </Text>
            <Button testID="pause-off" size="sm" onPress={endPause}>
              <Button.Label>Resume blocking</Button.Label>
            </Button>
          </>
        ) : (
          <>
            <Text testID="pause-status" className="text-muted">
              Off. Pause suspends blocks, Limits, Schedules and Nudges, and freezes your Streak.
            </Text>
            <View className="flex-row gap-2">
              <Button
                testID="pause-day"
                size="sm"
                onPress={() => startPause(Date.now() + 86_400_000)}
              >
                <Button.Label>Pause for a day</Button.Label>
              </Button>
              <Button
                testID="pause-on"
                size="sm"
                variant="secondary"
                onPress={() => startPause(null)}
              >
                <Button.Label>Pause until I resume</Button.Label>
              </Button>
            </View>
            {pauseNote && <Text className="text-danger">{pauseNote}</Text>}
          </>
        )}
      </Card>

      <Card variant="secondary" className="p-4 gap-2">
        <View className="flex-row items-center justify-between">
          <Card.Title>Schedules ({schedules.length})</Card.Title>
          <Pressable testID="add-schedule" onPress={() => setForm((f) => !f)}>
            <Text className="text-accent">{form ? "Cancel" : "+ Add schedule"}</Text>
          </Pressable>
        </View>
        <Button testID="bedtime-preset" size="sm" variant="secondary" onPress={startBedtime}>
          <Button.Label>Bedtime wind-down</Button.Label>
        </Button>
        {schedules.length === 0 && !form && (
          <Text className="text-muted">
            No Schedules. Block a Group or app on set days and times.
          </Text>
        )}
        {schedules.map((s) => {
          const isActive = active.includes(s.id);
          return (
            <View key={s.id} testID={`schedule-${s.id}`} className="gap-1 py-2">
              <View className="flex-row items-center justify-between">
                <Text className="text-foreground font-semibold flex-1" numberOfLines={1}>
                  {targetName(s)}
                </Text>
                {isActive && (
                  <View pointerEvents="none" className="mr-2">
                    <Chip variant="primary">
                      <Chip.Label>{pause ? "Paused" : "Active now"}</Chip.Label>
                    </Chip>
                  </View>
                )}
                <Switch
                  testID={`schedule-switch-${s.id}`}
                  value={s.enabled}
                  disabled={s.mode === "BEAST" && isActive}
                  onValueChange={async (v) => {
                    await setScheduleEnabled(s.id, v);
                    await refresh();
                  }}
                />
              </View>
              <Text className="text-muted">
                {describeSchedule(s)} · {s.mode === "BEAST" ? "Beast Mode" : "Focus Session"}
              </Text>
              {s.mode === "BEAST" && isActive ? (
                <Text className="text-muted">Beast Mode is on until this window closes.</Text>
              ) : (
                <Pressable
                  testID={`delete-schedule-${s.id}`}
                  onPress={async () => {
                    await deleteSchedule(s.id);
                    await refresh();
                  }}
                >
                  <Text className="text-danger">Remove</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        {form && (
          <View className="gap-2">
            <View className="flex-row gap-2">
              {DAY_LETTERS.map((letter, i) => {
                const d = i + 1;
                const on = days.includes(d);
                return (
                  <Pressable
                    key={d}
                    testID={`schedule-day-${DAY_NAMES[i]}`}
                    onPress={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                  >
                    <View pointerEvents="none">
                      <Chip variant={on ? "primary" : "secondary"}>
                        <Chip.Label>{letter}</Chip.Label>
                      </Chip>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <View className="flex-row gap-2">
              <TextInput
                testID="schedule-start"
                value={start}
                onChangeText={setStart}
                placeholder="From 09:00"
                className="text-foreground border border-border rounded-lg px-3 py-2 flex-1"
              />
              <TextInput
                testID="schedule-end"
                value={end}
                onChangeText={setEnd}
                placeholder="To 17:00"
                className="text-foreground border border-border rounded-lg px-3 py-2 flex-1"
              />
            </View>
            {startMin !== null && endMin !== null && endMin < startMin && (
              <Text className="text-muted">Ends the next day.</Text>
            )}
            <View className="flex-row gap-2">
              {(["FOCUS", "BEAST"] as const).map((m) => (
                <Pressable key={m} testID={`schedule-mode-${m}`} onPress={() => setMode(m)}>
                  <View pointerEvents="none">
                    <Chip variant={mode === m ? "primary" : "secondary"}>
                      <Chip.Label>{m === "FOCUS" ? "Focus Session" : "Beast Mode"}</Chip.Label>
                    </Chip>
                  </View>
                </Pressable>
              ))}
            </View>
            {mode === "BEAST" && (
              <Text className="text-muted">
                Beast Mode has no early end: you cannot pause or leave until the window closes.
              </Text>
            )}
            <Text className="text-muted">
              For {target ? targetName(target) : "(pick a Group or search an app)"}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {groups.map((g) => (
                <Pressable
                  key={g.id}
                  testID={`schedule-target-group-${g.name}`}
                  onPress={() => setTarget({ pkg: null, groupId: g.id })}
                >
                  <View pointerEvents="none">
                    <Chip variant={target?.groupId === g.id ? "primary" : "secondary"}>
                      <Chip.Label>{g.name}</Chip.Label>
                    </Chip>
                  </View>
                </Pressable>
              ))}
            </View>
            <TextInput
              testID="schedule-app-search"
              value={query}
              onChangeText={setQuery}
              placeholder="Search an app"
              className="text-foreground border border-border rounded-lg px-3 py-2"
            />
            {matches.map((a) => (
              <Pressable
                key={a.pkg}
                testID={`schedule-target-${a.pkg}`}
                onPress={() => setTarget({ pkg: a.pkg, groupId: null })}
                className="py-1"
              >
                <Text className="text-foreground">{a.label}</Text>
              </Pressable>
            ))}
            <Button testID="save-schedule" size="sm" isDisabled={!canSave} onPress={save}>
              <Button.Label>Save schedule</Button.Label>
            </Button>
            {error && <Text className="text-danger">{error}</Text>}
          </View>
        )}
      </Card>
    </ScrollView>
  );
}

import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { mirrorSchedules } from "@/lib/db/schedules";
import { reporter } from "@/lib/log";
import { addDays } from "@/lib/progress";
import {
  addWindDownHabit,
  endWindDownHabit,
  loadSleepLogs,
  saveSleep,
  windDownHabitId,
  type SleepLog,
} from "@/lib/sleep-store";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

const hours = (m: number) => `${Math.floor(m / 60)} h ${m % 60} min`;

/** Morning sleep log for the last seven days, plus the optional Wind down Habit. */
export default function Sleep() {
  const [today] = useState(() => dayOf(Date.now()));
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, -i));
  const [day, setDay] = useState(today);
  const [bedtime, setBedtime] = useState("23:00");
  const [wake, setWake] = useState("07:00");
  const [rest, setRest] = useState(3);
  const [logs, setLogs] = useState<SleepLog[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [windDown, setWindDown] = useState(false);
  const [sunset, setSunset] = useState(false);
  const [windMessage, setWindMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const db = await habitDb();
    setLogs(await loadSleepLogs(db));
    setWindDown((await windDownHabitId(db)) !== null);
  }, []);
  useEffect(() => {
    Promise.resolve().then(load).catch(reporter("sleep"));
  }, [load]);

  const pick = (d: string) => {
    setDay(d);
    const l = logs.find((x) => x.day === d);
    if (l) {
      setBedtime(l.bedtime);
      setWake(l.wakeTime);
      setRest(l.rest);
    }
  };

  const save = async () => {
    const r = await saveSleep(await habitDb(), day, { bedtime, wakeTime: wake, rest }, Date.now());
    setMessage(r.ok ? "Saved." : r.error);
    if (r.ok) await load();
  };

  const startWindDown = async () => {
    const r = await addWindDownHabit(
      await habitDb(),
      { bedtime, wakeTime: wake, sunset },
      Date.now(),
      mirrorSchedules,
    );
    setWindMessage(
      r.ok
        ? sunset
          ? "Wind down added, with a phone block from bedtime to wake time."
          : "Wind down added at your bedtime."
        : r.error,
    );
    if (r.ok) await load();
  };

  const stopWindDown = async () => {
    await endWindDownHabit(await habitDb(), Date.now(), mirrorSchedules);
    setWindMessage("Wind down ended. Only the block it made was removed.");
    await load();
  };

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Sleep" }} />
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Last night
        </QText>
        <QText tone="muted">
          Pick the morning, then bedtime, wake time and how rested you feel.
        </QText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {days.map((d) => (
            <QChip
              key={d}
              testID={`sleep-day-${d}`}
              label={d === today ? "Today" : d.slice(5)}
              selected={d === day}
              onPress={() => pick(d)}
            />
          ))}
        </View>
        <QText variant="label">Bedtime (24 h, like 23:30)</QText>
        <QInput testID="sleep-bedtime" value={bedtime} onChangeText={setBedtime} />
        <QText variant="label">Wake time</QText>
        <QInput testID="sleep-wake" value={wake} onChangeText={setWake} />
        <QText variant="label">Rest, 1 to 5</QText>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <QChip
              key={n}
              testID={`sleep-rest-${n}`}
              label={String(n)}
              selected={rest === n}
              onPress={() => setRest(n)}
            />
          ))}
        </View>
        <QButton testID="sleep-save" label="Save sleep" onPress={save} />
        {message ? <QText tone="muted">{message}</QText> : null}
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Wind down
        </QText>
        <QText tone="muted">
          A Habit cued at your bedtime. It can also block your Blocklist from bedtime to wake time.
        </QText>
        {windDown ? (
          <QButton
            testID="sleep-winddown-end"
            variant="secondary"
            label="End Wind down"
            onPress={() => stopWindDown().catch(reporter("sleep"))}
          />
        ) : (
          <>
            <QChip
              testID="sleep-sunset"
              label="Block my apps from bedtime to wake time"
              selected={sunset}
              onPress={() => setSunset((s) => !s)}
            />
            <QButton
              testID="sleep-winddown-add"
              label="Add Wind down"
              onPress={() => startWindDown().catch(reporter("sleep"))}
            />
          </>
        )}
        {windMessage ? <QText tone="muted">{windMessage}</QText> : null}
      </QCard>

      {[...logs]
        .reverse()
        .slice(0, 14)
        .map((l) => (
          <QCard key={l.day} style={{ gap: spacing.xs }}>
            <QText variant="label">{l.day}</QText>
            <QText>
              {l.bedtime} to {l.wakeTime}, {hours(l.minutes)}, rest {l.rest} of 5
            </QText>
          </QCard>
        ))}
    </QScreen>
  );
}

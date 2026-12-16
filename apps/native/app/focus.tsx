import { useEffect, useState } from "react";
import { Alert, Switch, View } from "react-native";

import { QButton, QCard, QChip, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { drainSessionOutcomes, recentSessions, setFocusLabel } from "@/lib/db/focus";
import { loadHabits } from "@/lib/habit-store";
import { loadMeasurements } from "@/lib/measurement-store";
import {
  FOCUS_PRESET_MINUTES,
  formatRemaining,
  remainingMillis,
  type SessionRecordRow,
} from "@/lib/focus";
import { useFocusSession } from "@/lib/focus-runtime";
import { BEAST_VPN_PROMPT } from "@/lib/site-vpn";
import { minutes } from "@/lib/usage";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../modules/blocker";
import { reporter } from "@/lib/log";

const OUTCOME_LABEL = {
  COMPLETED: "Completed",
  ENDED_EARLY: "Ended early",
  EMERGENCY_EXIT: "Emergency exit",
} as const;

export default function Focus() {
  const { colors } = useQuestTheme();
  const { session, now, refresh, finishedTick } = useFocusSession();
  const [beast, setBeast] = useState(false);
  const [history, setHistory] = useState<SessionRecordRow[]>([]);

  useEffect(() => {
    drainSessionOutcomes()
      .then(() => recentSessions())
      .then(setHistory)
      .catch(reporter("focus"));
  }, [finishedTick, session]);

  // Habits that keep minutes can label a session: its minutes log to that Habit once.
  const [labels, setLabels] = useState<{ id: string; name: string }[]>([]);
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    habitDb()
      .then(async (d) => {
        const mins = new Set(
          (await loadMeasurements(d)).filter((m) => m.unit === "min").map((m) => m.habitId),
        );
        const habits = await loadHabits(d);
        setLabels(
          habits
            .filter((h) => !h.archivedAt && mins.has(h.id))
            .map((h) => ({ id: h.id, name: h.name })),
        );
      })
      .catch(reporter("focus"));
  }, []);

  const start = (minutes: number) => {
    setFocusLabel(beast ? null : label).catch(reporter("focus"));
    Blocker.startSession(beast ? "BEAST" : "FOCUS", minutes);
    refresh();
  };

  const toggleBeast = (on: boolean) => {
    if (!on) return setBeast(false);
    Alert.alert(
      "Beast Mode",
      "You cannot end a Beast Mode session early. The only way out is an emergency exit: hold a button for 30 seconds, then type a phrase.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Turn on",
          style: "destructive",
          onPress: () => {
            setBeast(true);
            // Always-on VPN can only be switched by the owner, so ask while they are choosing to be locked in.
            if (Blocker.isSiteBlockingWanted()) {
              Alert.alert(BEAST_VPN_PROMPT.title, BEAST_VPN_PROMPT.body, [
                { text: BEAST_VPN_PROMPT.skip, style: "cancel" },
                { text: BEAST_VPN_PROMPT.action, onPress: () => Blocker.openVpnSettings() },
              ]);
            }
          },
        },
      ],
    );
  };

  return (
    <QScreen pushed>
      {session ? (
        <QCard style={{ gap: spacing.md }}>
          <QText variant="title" accessibilityRole="header">
            {session.mode === "BEAST" ? "Beast Mode" : "Focus Session"}
          </QText>
          <QText
            testID="focus-remaining"
            variant="display"
            accessibilityLabel={`${formatRemaining(remainingMillis(session, now))} remaining`}
          >
            {formatRemaining(remainingMillis(session, now))}
          </QText>
          <QText tone="muted">Your whole Blocklist is blocked, with no Passes.</QText>
          {session.mode === "BEAST" ? (
            <QButton
              testID="focus-emergency"
              label="Emergency exit"
              variant="danger"
              onPress={() => Blocker.showEmergencyExit()}
            />
          ) : (
            <QButton
              testID="focus-end"
              label="End early"
              variant="secondary"
              onPress={() => {
                Blocker.endSessionEarly();
                refresh();
              }}
            />
          )}
        </QCard>
      ) : (
        <>
          <QCard>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
              }}
            >
              <View style={{ flex: 1, gap: spacing.xs }}>
                <QText variant="title">Beast Mode</QText>
                <QText tone="muted">
                  No early end. Leaving needs an emergency exit: hold 30 seconds, then type a
                  phrase.
                </QText>
              </View>
              <Switch
                testID="beast-toggle"
                accessibilityLabel="Beast Mode"
                value={beast}
                onValueChange={toggleBeast}
                trackColor={{ false: colors.surfaceMuted, true: colors.danger }}
                thumbColor={colors.surface}
              />
            </View>
          </QCard>
          <QCard style={{ gap: spacing.md }}>
            <QText variant="title" accessibilityRole="header">
              {beast ? "Start Beast Mode" : "Start a Focus Session"}
            </QText>
            {!beast && labels.length > 0 ? (
              <View style={{ gap: spacing.xs }}>
                <QText tone="muted">Label with a Habit to log its minutes (optional)</QText>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: spacing.sm,
                  }}
                >
                  {labels.map((l) => (
                    <QChip
                      key={l.id}
                      label={l.name}
                      selected={label === l.id}
                      onPress={() => setLabel(label === l.id ? null : l.id)}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: spacing.sm,
              }}
            >
              {FOCUS_PRESET_MINUTES.map((m) => (
                <QButton
                  key={m}
                  testID={`focus-start-${m}`}
                  label={`${m} min`}
                  accessibilityLabel={`Start ${beast ? "Beast Mode" : "Focus Session"} for ${m} minutes`}
                  variant={beast ? "danger" : "primary"}
                  onPress={() => start(m)}
                />
              ))}
            </View>
          </QCard>
        </>
      )}
      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Recent sessions
        </QText>
        {history.length === 0 ? <QText tone="muted">None yet.</QText> : null}
        {history.map((h) => (
          <QText key={h.startMillis}>
            {new Date(h.startMillis).toLocaleString()} · {h.mode === "BEAST" ? "Beast" : "Focus"}{" "}
            {minutes(h.plannedMillis)} min · {OUTCOME_LABEL[h.outcome]}
          </QText>
        ))}
      </QCard>
    </QScreen>
  );
}

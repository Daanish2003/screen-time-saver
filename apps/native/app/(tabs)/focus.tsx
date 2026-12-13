import { minutes } from "@/lib/usage";
import { Button, Card, Switch } from "heroui-native";
import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";

import { Container } from "@/components/container";
import { drainSessionOutcomes, recentSessions } from "@/lib/db/focus";
import {
  FOCUS_PRESET_MINUTES,
  formatRemaining,
  remainingMillis,
  type SessionRecordRow,
} from "@/lib/focus";
import { useFocusSession } from "@/lib/focus-runtime";

import Blocker from "../../modules/blocker";
import { reporter } from "@/lib/log";

const OUTCOME_LABEL = {
  COMPLETED: "Completed",
  ENDED_EARLY: "Ended early",
  EMERGENCY_EXIT: "Emergency exit",
} as const;

export default function Focus() {
  const { session, now, refresh, finishedTick } = useFocusSession();
  const [beast, setBeast] = useState(false);
  const [history, setHistory] = useState<SessionRecordRow[]>([]);

  useEffect(() => {
    drainSessionOutcomes()
      .then(() => recentSessions())
      .then(setHistory)
      .catch(reporter("focus"));
  }, [finishedTick, session]);

  const start = (minutes: number) => {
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
        { text: "Turn on", style: "destructive", onPress: () => setBeast(true) },
      ],
    );
  };

  return (
    <Container className="p-6">
      <Text className="text-3xl font-bold text-foreground mb-4">Focus</Text>
      {session ? (
        <Card variant="secondary" className="p-4 mb-4">
          <Card.Title>{session.mode === "BEAST" ? "Beast Mode" : "Focus Session"}</Card.Title>
          <Text testID="focus-remaining" className="text-5xl font-bold text-foreground my-3">
            {formatRemaining(remainingMillis(session, now))}
          </Text>
          <Text className="text-muted mb-3">Your whole Blocklist is blocked, with no Passes.</Text>
          {session.mode === "BEAST" ? (
            <Button
              testID="focus-emergency"
              variant="danger"
              onPress={() => Blocker.showEmergencyExit()}
            >
              <Button.Label>Emergency exit</Button.Label>
            </Button>
          ) : (
            <Button
              testID="focus-end"
              variant="secondary"
              onPress={() => {
                Blocker.endSessionEarly();
                refresh();
              }}
            >
              <Button.Label>End early</Button.Label>
            </Button>
          )}
        </Card>
      ) : (
        <>
          <Card variant="secondary" className="p-4 mb-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Card.Title>Beast Mode</Card.Title>
                <Text className="text-muted">
                  No early end. Leaving needs an emergency exit: hold 30 seconds, then type a
                  phrase.
                </Text>
              </View>
              <Switch testID="beast-toggle" isSelected={beast} onSelectedChange={toggleBeast} />
            </View>
          </Card>
          <Card variant="secondary" className="p-4 mb-4">
            <Card.Title>{beast ? "Start Beast Mode" : "Start a Focus Session"}</Card.Title>
            <View className="flex-row flex-wrap gap-2 mt-2">
              {FOCUS_PRESET_MINUTES.map((m) => (
                <Button
                  key={m}
                  testID={`focus-start-${m}`}
                  variant={beast ? "danger" : "primary"}
                  onPress={() => start(m)}
                >
                  <Button.Label>{m} min</Button.Label>
                </Button>
              ))}
            </View>
          </Card>
        </>
      )}
      <Card variant="secondary" className="p-4">
        <Card.Title>Recent sessions</Card.Title>
        {history.length === 0 ? <Text className="text-muted">None yet.</Text> : null}
        {history.map((h) => (
          <Text key={h.startMillis} className="text-foreground py-1">
            {new Date(h.startMillis).toLocaleString()} · {h.mode === "BEAST" ? "Beast" : "Focus"}{" "}
            {minutes(h.plannedMillis)} min · {OUTCOME_LABEL[h.outcome]}
          </Text>
        ))}
      </Card>
    </Container>
  );
}

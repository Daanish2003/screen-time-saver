import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { QButton, QCard, QText } from "@/components/ui";
import { drainNativeEvents, loadIntentNotes } from "@/lib/db";
import { loadSettings } from "@/lib/db/settings";
import { checkinsDue, type IntentNoteRow } from "@/lib/intent-checkin";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

import Blocker from "../modules/blocker";

const SEEN_KEY = "intent_checkin_seen";
const MIN = 60_000;

/** "You planned: ... Did you?" for a finished Pass, shown on Home as well as in the Pass-end notification. */
export function IntentCheckin() {
  const [due, setDue] = useState<IntentNoteRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await drainNativeEvents();
        const [notes, settings] = await Promise.all([loadIntentNotes(), loadSettings()]);
        setDue(
          checkinsDue({
            notes,
            now: Date.now(),
            passMs: settings.passMinutes * MIN,
            seenUpTo: Number(Blocker.getItem(SEEN_KEY)) || 0,
          }),
        );
      })().catch(reporter("intent-checkin"));
    }, []),
  );

  if (due.length === 0) return null;
  const latest = due[due.length - 1];
  const dismiss = () => {
    Blocker.setItem(SEEN_KEY, String(latest.atMillis));
    setDue([]);
  };
  return (
    <QCard testID="intent-checkin" variant="tinted" style={{ gap: spacing.sm }}>
      <QText variant="title" accessibilityRole="header">
        Pass ended
      </QText>
      <QText>You planned: {latest.note}. Did you?</QText>
      {due.length > 1 ? <QText tone="muted">and {due.length - 1} earlier</QText> : null}
      <QButton label="Got it" variant="secondary" onPress={dismiss} />
    </QCard>
  );
}

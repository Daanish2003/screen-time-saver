import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { JOURNAL_PROMPTS, type JournalEntry } from "@/lib/journal";
import { authenticate } from "@/lib/journal-lock-runtime";
import {
  ensureJournalHabit,
  getEntry,
  isJournalLocked,
  loadEntries,
  saveEntry,
} from "@/lib/journal-store";
import { loadReflections, type Reflection } from "@/lib/prompt-set-store";
import { reporter } from "@/lib/log";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

type Fields = { wentWell: string; wasHard: string; willChange: string; text: string };
const EMPTY: Fields = { wentWell: "", wasHard: "", willChange: "", text: "" };

/** Private daily journal: three optional prompts and free text. Optional device lock. */
export default function Journal() {
  const [unlocked, setUnlocked] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [past, setPast] = useState<JournalEntry[]>([]);
  const [reflections, setReflections] = useState<Reflection[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const db = await habitDb();
    await ensureJournalHabit(db, Date.now());
    const today = await getEntry(db, dayOf(Date.now()));
    if (today) {
      setFields({
        wentWell: today.wentWell,
        wasHard: today.wasHard,
        willChange: today.willChange,
        text: today.text,
      });
    }
    setPast((await loadEntries(db)).filter((e) => e.day !== dayOf(Date.now())).slice(0, 14));
    setReflections((await loadReflections(db)).slice(0, 14));
  }, []);

  const unlock = useCallback(async () => {
    const db = await habitDb();
    if (!(await isJournalLocked(db))) return setUnlocked(true);
    const r = await authenticate("Open your journal");
    if (r === "ok") return setUnlocked(true);
    setLockMessage(
      r === "unavailable"
        ? "Device lock is not available. Set a screen lock on your phone to open the journal."
        : "Could not unlock.",
    );
  }, []);

  useEffect(() => {
    Promise.resolve().then(unlock).catch(reporter("journal"));
  }, [unlock]);
  useEffect(() => {
    if (unlocked) Promise.resolve().then(load).catch(reporter("journal"));
  }, [unlocked, load]);

  if (!unlocked) {
    return (
      <QScreen>
        <Stack.Screen options={{ title: "Journal" }} />
        <QCard style={{ gap: spacing.md }}>
          <QText variant="title">Journal is locked</QText>
          {lockMessage ? <QText tone="muted">{lockMessage}</QText> : null}
          <QButton
            testID="journal-unlock"
            label="Unlock"
            onPress={() => unlock().catch(reporter("journal"))}
          />
        </QCard>
      </QScreen>
    );
  }

  const set = (k: keyof Fields) => (v: string) => setFields((f) => ({ ...f, [k]: v }));
  const save = async () => {
    const r = await saveEntry(await habitDb(), fields, Date.now());
    setMessage(r.ok ? "Saved. That counts as today's entry." : r.error);
    if (r.ok) await load();
  };

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Journal" }} />
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Today
        </QText>
        <QText tone="muted">One entry a day. Answer one prompt or write a few words.</QText>
        {JOURNAL_PROMPTS.map((p) => (
          <View key={p.key} style={{ gap: spacing.xs }}>
            <QText variant="label">{p.label}</QText>
            <QInput
              testID={`journal-${p.key}`}
              multiline
              placeholder={p.label}
              value={fields[p.key]}
              onChangeText={set(p.key)}
            />
          </View>
        ))}
        <QInput
          testID="journal-text"
          multiline
          placeholder="Anything else"
          value={fields.text}
          onChangeText={set("text")}
          style={{ minHeight: 120, textAlignVertical: "top" }}
        />
        <QButton testID="journal-save" label="Save entry" onPress={save} />
        {message ? <QText tone="muted">{message}</QText> : null}
      </QCard>
      {past.map((e) => (
        <QCard key={e.day} style={{ gap: spacing.xs }}>
          <QText variant="label">{e.tag ? `${e.day} · ${e.tag}` : e.day}</QText>
          {[e.wentWell, e.wasHard, e.willChange, e.text].filter(Boolean).map((line, i) => (
            <QText key={i}>{line}</QText>
          ))}
        </QCard>
      ))}
      {reflections.map((r) => (
        <QCard key={r.id} testID={`reflection-${r.id}`} style={{ gap: spacing.xs }}>
          <QText variant="label">{`${r.day} · ${r.title}`}</QText>
          {r.answers.map((line, i) => (
            <QText key={i}>{line}</QText>
          ))}
        </QCard>
      ))}
    </QScreen>
  );
}

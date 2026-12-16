import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import {
  Companion,
  QButton,
  QCard,
  QInput,
  QLinkRow,
  QPlayerStrip,
  QScreen,
  QText,
} from "@/components/ui";
import { getYearlyFocusWord, setYearlyFocusWord } from "@/lib/life-wheel-store";
import { habitDb } from "@/lib/db/habits";
import { refreshProgress } from "@/lib/db/progress";
import { getIdentity, type Identity } from "@/lib/habit-store";
import { reporter } from "@/lib/log";
import type { ProgressResult } from "@/lib/progress";
import { useProgressTab } from "@/lib/use-progress-tab";
import { spacing } from "@/theme";

/** You, in four sections: Identity and Mo, Rewards, Settings, Help. */
export default function You() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [year] = useState(() => new Date().getFullYear().toString());
  const [focusWord, setFocusWord] = useState<string | null>(null);
  const [editingWord, setEditingWord] = useState(false);
  const [wordDraft, setWordDraft] = useState("");
  const saveWord = async () => {
    setEditingWord(false);
    const db = await habitDb();
    if (wordDraft.trim()) await setYearlyFocusWord(db, year, wordDraft, Date.now());
    setFocusWord(await getYearlyFocusWord(db, year));
  };
  useFocusEffect(
    useCallback(() => {
      habitDb()
        .then((db) => getYearlyFocusWord(db, year))
        .then(setFocusWord)
        .catch(reporter("you"));
      refreshProgress().then(setProgress).catch(reporter("you"));
      habitDb().then(getIdentity).then(setIdentity).catch(reporter("you"));
    }, [year]),
  );
  const tab = useProgressTab();
  const level = progress?.level;
  return (
    <QScreen title="You">
      <QCard testID="you-identity" style={{ alignItems: "center", gap: spacing.md }}>
        <Companion state="idle" size={96} />
        <QText variant="title" style={{ textAlign: "center" }} accessibilityRole="header">
          {identity?.text ?? "Who do you want to become?"}
        </QText>
        {editingWord ? (
          <QInput
            testID="focus-word-input"
            autoFocus
            placeholder="One word for this year"
            value={wordDraft}
            onChangeText={setWordDraft}
            onSubmitEditing={saveWord}
            onBlur={saveWord}
          />
        ) : (
          <QButton
            testID="focus-word"
            variant="secondary"
            label={focusWord ? `Word for ${year}: ${focusWord}` : "Set your word for the year"}
            onPress={() => {
              setWordDraft(focusWord ?? "");
              setEditingWord(true);
            }}
          />
        )}
      </QCard>

      {level ? (
        <QPlayerStrip
          testID="you-status"
          level={level.level}
          intoLevel={level.intoLevel}
          forNext={level.forNext}
          stats={tab?.stats}
        />
      ) : null}

      {tab?.recovery ? (
        <QCard testID="you-recovery" style={{ gap: spacing.xs }}>
          <QText variant="title">{tab.recovery.title}</QText>
          <QText tone="muted">{tab.recovery.description}</QText>
        </QCard>
      ) : null}

      <QCard>
        <QLinkRow
          testID="link-goals"
          label="Goals"
          hint="Milestones and the Habits that go with them"
          onPress={() => router.push("/goals")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-rewards"
          label="Rewards"
          hint="Points, Badges, Weekly challenge, Quests"
          value={progress ? `${progress.points} Points` : undefined}
          onPress={() => router.push("/rewards")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-journal"
          label="Journal"
          hint="One private entry a day"
          onPress={() => router.push("/journal")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-sleep"
          label="Sleep"
          hint="Log last night, plus an optional Wind down"
          onPress={() => router.push("/sleep")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-reading"
          label="Reading"
          hint="Books, pages or minutes a day"
          onPress={() => router.push("/reading")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-settings"
          label="Settings"
          hint="Screen-time goal, Passes, Nudges, backup"
          onPress={() => router.push("/settings")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-help"
          label="Help"
          hint="What Streak, XP, Points, Pass, Starter and Cue mean"
          onPress={() => router.push("/help")}
        />
      </QCard>
    </QScreen>
  );
}

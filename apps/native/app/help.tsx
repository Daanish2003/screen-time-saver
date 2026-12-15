import { View } from "react-native";

import { QCard, QScreen, QText } from "@/components/ui";
import { spacing } from "@/theme";

const TERMS: { term: string; meaning: string }[] = [
  {
    term: "Streak",
    meaning: "The number of days in a row you stayed under every Limit. Pause mode freezes it.",
  },
  {
    term: "XP",
    meaning: "A score that only grows. It sets your Level and never gets spent.",
  },
  {
    term: "Points",
    meaning:
      "A score you can spend on Rewards and Streak freezes. You earn it from Focus Sessions, days under your Limits and Quests.",
  },
  {
    term: "Pass",
    meaning:
      "A short, time-boxed way into a blocked app (5 minutes by default), earned at the block screen. Up to 3 per app per day, never during a Focus Session.",
  },
  {
    term: "Starter",
    meaning:
      "The 2-minute version of a Habit. Doing it counts as a day and keeps your Habit streak going.",
  },
  {
    term: "Cue",
    meaning: "What prompts a Habit: a time, a place or finishing another Habit.",
  },
  {
    term: "Weekly challenge",
    meaning: "One goal for the week with a bigger reward in XP and Points.",
  },
  {
    term: "Blocking status",
    meaning:
      "Whether the blocking service is running. If it is off, apps are not being blocked and you will see a red notice.",
  },
];

/** Plain-language glossary of the words the app uses. */
export default function Help() {
  return (
    <QScreen pushed>
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          What the words mean
        </QText>
        {TERMS.map((t) => (
          <View
            key={t.term}
            testID={`help-${t.term}`}
            accessible
            accessibilityLabel={`${t.term}. ${t.meaning}`}
            style={{ gap: spacing.xs }}
          >
            <QText variant="label">{t.term}</QText>
            <QText tone="muted">{t.meaning}</QText>
          </View>
        ))}
      </QCard>
    </QScreen>
  );
}

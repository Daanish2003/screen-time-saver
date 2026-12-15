import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";

import { rankForLevel } from "@/lib/rank";
import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QCard } from "./card";
import { QProgressBar } from "./progress-bar";
import { QText } from "./text";

type Props = {
  level: number;
  /** XP earned inside the current Level, and what that Level needs in total. */
  intoLevel: number;
  forNext: number;
  /** Omit to hide the streak flame (the Streak lives on Today only). */
  streak?: number;
  /** Area Stats shown as a quiet row under the XP bar (Area name and its Stat). */
  stats?: { areaId: string; name: string; value: number }[];
  testID?: string;
};

/** Rank chip, Level, XP bar and (on Today) the Streak flame, read by TalkBack as one sentence. */
export function QPlayerStrip({ level, intoLevel, forNext, streak, stats, testID }: Props) {
  const { colors } = useQuestTheme();
  const rank = rankForLevel(level);
  const statsLabel =
    stats && stats.length > 0
      ? `, Stats ${stats.map((s) => `${s.name} ${s.value}`).join(", ")}`
      : "";
  const flame = streak !== undefined ? `, ${streak}-day Streak` : "";
  return (
    <QCard
      testID={testID}
      accessible
      accessibilityLabel={`Rank ${rank}, Level ${level}, ${intoLevel} of ${forNext} XP to the next Level${flame}${statsLabel}`}
      style={{ gap: spacing.sm }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View
          style={{
            minWidth: 32,
            height: 32,
            borderRadius: radius.sm,
            backgroundColor: colors.secondary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <QText testID="player-rank" variant="label" style={{ color: colors.onSecondary }}>
            {rank}
          </QText>
        </View>
        <QText testID="player-level" variant="label" style={{ flex: 1 }}>
          Level {level}
        </QText>
        {streak !== undefined ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Ionicons name="flame" size={18} color={colors.warning} />
            <QText testID="home-streak" variant="label">
              {streak}-day Streak
            </QText>
          </View>
        ) : null}
      </View>
      <QProgressBar
        height={6}
        fraction={forNext > 0 ? intoLevel / forNext : 0}
        label={`${intoLevel} of ${forNext} XP to the next Level`}
      />
      <QText variant="caption" tone="muted">
        {intoLevel} / {forNext} XP
      </QText>
      {stats && stats.length > 0 ? (
        <View
          testID="area-stats"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}
        >
          {stats.map((s) => (
            <QText key={s.areaId} testID={`stat-${s.areaId}`} variant="caption" tone="muted">
              {s.name} {s.value}
            </QText>
          ))}
        </View>
      ) : null}
    </QCard>
  );
}

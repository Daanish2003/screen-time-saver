import { View } from "react-native";

import { radius } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

type Props = {
  /** 0..1; values outside are clamped. */
  fraction: number;
  /** TalkBack label, e.g. "Focus for 150 minutes, 30 of 150". */
  label: string;
  tone?: "primary" | "success" | "danger";
  height?: number;
};

/** Thin progress bar. Static (no animation), so it is safe under reduced motion. */
export function QProgressBar({ fraction, label, tone = "primary", height = 8 }: Props) {
  const { colors } = useQuestTheme();
  const f = Math.min(Math.max(fraction, 0), 1);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(f * 100) }}
      style={{
        height,
        borderRadius: radius.pill,
        backgroundColor: colors.surfaceMuted,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height,
          width: `${f * 100}%`,
          borderRadius: radius.pill,
          backgroundColor: colors[tone],
        }}
      />
    </View>
  );
}

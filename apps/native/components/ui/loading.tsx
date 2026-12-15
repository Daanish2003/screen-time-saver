import { useEffect } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { Companion } from "./companion";
import { QText } from "./text";

type SkeletonProps = { height?: number; width?: ViewStyle["width"]; style?: ViewStyle };

/** A placeholder block for content that is still loading. Pulses; held still under reduced motion. */
export function QSkeleton({ height = 16, width = "100%", style }: SkeletonProps) {
  const { colors, reduceMotion } = useQuestTheme();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    t.value = withRepeat(
      withTiming(1, { duration: 800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(t);
  }, [reduceMotion, t]);

  const pulse = useAnimatedStyle(() => ({ opacity: reduceMotion ? 0.7 : 0.45 + 0.4 * t.value }));

  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      style={[
        { height, width, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
        pulse,
        style,
      ]}
    />
  );
}

/** A card-shaped skeleton: a title line and a few body lines. */
export function QSkeletonCard({ lines = 2 }: { lines?: number }) {
  const { colors } = useQuestTheme();
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
      }}
    >
      <QSkeleton height={20} width="45%" />
      {Array.from({ length: lines }, (_, i) => (
        <QSkeleton key={i} width={i === lines - 1 ? "70%" : "100%"} />
      ))}
    </View>
  );
}

/** Whole-screen loading state: Mo and a short line. One TalkBack announcement, marked busy. */
export function QLoading({ label = "Getting things ready" }: { label?: string }) {
  return (
    <View
      testID="loading"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={{ alignItems: "center", gap: spacing.lg, paddingVertical: spacing.xxl }}
    >
      <Companion state="idle" size={96} />
      <QText tone="muted">{label}</QText>
    </View>
  );
}

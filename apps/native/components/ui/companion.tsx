import { useEffect } from "react";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";

import { COMPANION_LABELS, companionAnimation, type CompanionState } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

type Props = {
  state?: CompanionState;
  size?: number;
};

/**
 * Mo the fox. Idle, happy, breathing, celebrating. Under reduced motion the fox is drawn still
 * (same face, no movement). Exposed to TalkBack as one image with a state label.
 */
export function Companion({ state = "idle", size = 120 }: Props) {
  const { colors, reduceMotion } = useQuestTheme();
  const anim = companionAnimation(state, reduceMotion);
  const t = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(t);
    t.value = 0;
    if (anim.animated) {
      t.value = withRepeat(
        withTiming(1, { duration: anim.cycleMs / 2, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
    }
    return () => cancelAnimation(t);
  }, [anim.animated, anim.cycleMs, t]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + (anim.scaleTo - 1) * t.value },
      { translateY: -anim.bounce * t.value },
    ],
  }));

  const eyes =
    anim.face === "joy" ? (
      // happy closed arcs
      <>
        <Path d="M36 56 Q42 48 48 56" stroke={colors.foxInk} strokeWidth={3} fill="none" />
        <Path d="M72 56 Q78 48 84 56" stroke={colors.foxInk} strokeWidth={3} fill="none" />
      </>
    ) : (
      <>
        <Circle cx={42} cy={54} r={4} fill={colors.foxInk} />
        <Circle cx={78} cy={54} r={4} fill={colors.foxInk} />
      </>
    );
  const mouth =
    anim.face === "calm"
      ? "M54 72 Q60 75 66 72"
      : anim.face === "smile"
        ? "M52 70 Q60 80 68 70"
        : "M50 68 Q60 86 70 68";

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={COMPANION_LABELS[state]}
      style={[{ width: size, height: size }, style]}
    >
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Path d="M16 14 L40 36 L22 52 Z" fill={colors.fox} />
        <Path d="M104 14 L80 36 L98 52 Z" fill={colors.fox} />
        <Ellipse cx={60} cy={66} rx={46} ry={40} fill={colors.fox} />
        <Ellipse cx={60} cy={84} rx={28} ry={20} fill={colors.foxBelly} />
        {eyes}
        <Ellipse cx={60} cy={64} rx={5} ry={4} fill={colors.foxInk} />
        <Path d={mouth} stroke={colors.foxInk} strokeWidth={3} fill="none" strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

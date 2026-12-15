import { useEffect } from "react";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";

import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QText } from "./text";

type Props = { message: string | null; onHide: () => void; ms?: number };

/**
 * Short confirmation pill, e.g. "+10 XP". Announced politely to TalkBack; fades with no motion
 * under reduced motion. Absolutely positioned: render it as the last child of the screen.
 */
export function QToast({ message, onHide, ms = 2200 }: Props) {
  const { colors, reduceMotion } = useQuestTheme();
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onHide, ms);
    return () => clearTimeout(id);
  }, [message, onHide, ms]);
  if (!message) return null;
  return (
    <Animated.View
      testID="toast"
      accessibilityLiveRegion="polite"
      accessible
      accessibilityLabel={message}
      entering={reduceMotion ? undefined : FadeInDown}
      exiting={reduceMotion ? undefined : FadeOut}
      pointerEvents="none"
      style={{
        position: "absolute",
        bottom: spacing.xl,
        alignSelf: "center",
        paddingHorizontal: spacing.xl,
        paddingVertical: spacing.md,
        borderRadius: radius.md,
        backgroundColor: colors.text,
        boxShadow: colors.shadow,
      }}
    >
      <QText variant="label" style={{ color: colors.background }}>
        {message}
      </QText>
    </Animated.View>
  );
}

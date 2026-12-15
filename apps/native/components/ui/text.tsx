import { Text as RNText, type TextProps } from "react-native";

import { maxFontSizeMultiplier, type TypeVariant, type } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

type Props = TextProps & {
  variant?: TypeVariant;
  tone?: "default" | "muted" | "danger" | "primary" | "onPrimary" | "onDanger" | "onSecondary";
};

/** Themed text. Scales with the system font size (capped). */
export function QText({ variant = "body", tone = "default", style, ...props }: Props) {
  const { colors } = useQuestTheme();
  const color =
    tone === "muted"
      ? colors.textMuted
      : tone === "danger"
        ? colors.danger
        : tone === "primary"
          ? colors.primary
          : tone === "onPrimary"
            ? colors.onPrimary
            : tone === "onDanger"
              ? colors.onDanger
              : tone === "onSecondary"
                ? colors.onSecondary
                : colors.text;
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[type[variant], { color }, style]}
      {...props}
    />
  );
}

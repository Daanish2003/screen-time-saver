import { TextInput, type TextInputProps } from "react-native";

import { maxFontSizeMultiplier, minTouchTarget, radius, spacing, type } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

/** Themed text field. `accessibilityLabel` defaults to the placeholder so TalkBack names it. */
export function QInput({ style, placeholder, ...props }: TextInputProps) {
  const { colors } = useQuestTheme();
  return (
    <TextInput
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      accessibilityLabel={props.accessibilityLabel ?? placeholder}
      allowFontScaling
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        type.body,
        {
          minHeight: minTouchTarget,
          color: colors.text,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        },
        style,
      ]}
      {...props}
    />
  );
}

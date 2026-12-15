import { Pressable, type PressableProps } from "react-native";

import { minTouchTarget, radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QText } from "./text";

type Props = Omit<PressableProps, "children"> & {
  label: string;
  selected?: boolean;
};

/** Selectable chip. TalkBack hears the label and the selected state. */
export function QChip({ label, selected = false, disabled, style, ...props }: Props) {
  const { colors } = useQuestTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      style={(state) => [
        {
          minHeight: minTouchTarget,
          justifyContent: "center",
          paddingHorizontal: spacing.lg,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primary : colors.surface,
          opacity: disabled ? 0.5 : state.pressed ? 0.85 : 1,
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      <QText variant="label" style={{ color: selected ? colors.onPrimary : colors.text }}>
        {label}
      </QText>
    </Pressable>
  );
}

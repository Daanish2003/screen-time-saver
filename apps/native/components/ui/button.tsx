import { Pressable, type PressableProps } from "react-native";

import { minTouchTarget, radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QText } from "./text";

type Props = Omit<PressableProps, "children" | "accessibilityLabel"> & {
  /** Visible text; also the TalkBack label unless `accessibilityLabel` is given. */
  label: string;
  accessibilityLabel?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "md" | "lg";
  loading?: boolean;
};

/** Quest Map button. States: default, pressed, disabled, loading. Never smaller than 48dp tall. */
export function QButton({
  label,
  accessibilityLabel,
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  style,
  ...props
}: Props) {
  const { colors } = useQuestTheme();
  const off = disabled || loading;
  const scheme = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
    secondary: { bg: colors.secondary, fg: colors.onSecondary, border: colors.secondary },
    danger: { bg: colors.danger, fg: colors.onDanger, border: colors.danger },
    ghost: { bg: "transparent", fg: colors.text, border: colors.border },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: loading }}
      disabled={off}
      style={(state) => [
        {
          minHeight: size === "lg" ? 56 : minTouchTarget,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: scheme.border,
          backgroundColor: scheme.bg,
          alignItems: "center",
          justifyContent: "center",
          opacity: off ? 0.5 : state.pressed ? 0.85 : 1,
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      <QText variant="label" style={{ color: scheme.fg, textAlign: "center" }}>
        {loading ? `${label}...` : label}
      </QText>
    </Pressable>
  );
}

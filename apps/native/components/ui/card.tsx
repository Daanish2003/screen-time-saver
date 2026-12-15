import { View, type ViewProps } from "react-native";

import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

/**
 * Emphasis levels, loudest first:
 * - hero: indigo-tinted surface fading to the card colour, large radius. Once per screen, for the
 *   one thing to do next, with the accent button inside.
 * - standard (alias "plain"): a bordered surface. The default.
 * - tinted: soft green fill for a quiet highlight.
 * - quiet: no box at all; content sits on the screen background.
 * - alert: danger fill. Only for "blocking is off" and errors.
 */
export type CardVariant = "hero" | "standard" | "plain" | "tinted" | "quiet" | "alert";

type Props = ViewProps & {
  variant?: CardVariant;
  size?: "md" | "lg";
};

/** Quest Map surface. Text on `hero`, `tinted` and `alert` should use the matching QText `on*` tone. */
export function QCard({ variant = "standard", size = "md", style, ...props }: Props) {
  const { colors } = useQuestTheme();
  if (variant === "quiet") {
    return <View style={[{ gap: spacing.sm }, style]} {...props} />;
  }
  const fill =
    variant === "alert"
      ? colors.danger
      : variant === "hero"
        ? colors.secondary
        : variant === "tinted"
          ? colors.secondary
          : colors.surface;
  const raised = variant === "standard" || variant === "plain" || variant === "hero";
  const big = variant === "hero" || size === "lg";
  return (
    <View
      style={[
        {
          backgroundColor: fill,
          borderColor: raised ? colors.border : fill,
          boxShadow: raised ? colors.shadow : undefined,
          ...(variant === "hero"
            ? {
                experimental_backgroundImage: `linear-gradient(180deg, ${colors.secondary}, ${colors.surface} 70%)`,
              }
            : null),
          borderWidth: 1,
          borderRadius: big ? radius.lg : radius.md,
          padding: big ? spacing.xl : spacing.lg,
        },
        style,
      ]}
      {...props}
    />
  );
}

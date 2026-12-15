import { View, type ViewProps } from "react-native";

import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

type Props = ViewProps & {
  variant?: "plain" | "tinted" | "alert";
  size?: "md" | "lg";
};

/** Quest Map surface. `alert` is for loud states such as "Blocking is off". */
export function QCard({ variant = "plain", size = "md", style, ...props }: Props) {
  const { colors } = useQuestTheme();
  const bg =
    variant === "alert" ? colors.danger : variant === "tinted" ? colors.secondary : colors.surface;
  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderColor: variant === "plain" ? colors.border : bg,
          borderWidth: 1,
          borderRadius: size === "lg" ? radius.lg : radius.md,
          padding: size === "lg" ? spacing.xl : spacing.lg,
        },
        style,
      ]}
      {...props}
    />
  );
}

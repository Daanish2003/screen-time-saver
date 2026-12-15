import { View, type ViewProps } from "react-native";

import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QText } from "./text";

type Props = ViewProps & { label: string; value: string; hint?: string; a11y?: string };

/** Dense stat tile: small label, big value, optional hint. Read by TalkBack as one sentence. */
export function QStatTile({ label, value, hint, a11y, style, ...props }: Props) {
  const { colors } = useQuestTheme();
  return (
    <View
      accessible
      accessibilityLabel={a11y ?? `${label}: ${value}${hint ? `, ${hint}` : ""}`}
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.md,
          padding: spacing.md,
          gap: spacing.xs,
          minWidth: 140,
          flexGrow: 1,
          flexBasis: "45%",
        },
        style,
      ]}
      {...props}
    >
      <QText variant="caption" tone="muted">
        {label}
      </QText>
      <QText variant="title" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </QText>
      {hint ? (
        <QText variant="caption" tone="muted" numberOfLines={1}>
          {hint}
        </QText>
      ) : null}
    </View>
  );
}

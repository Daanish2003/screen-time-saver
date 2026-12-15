import { Pressable, View, type PressableProps } from "react-native";

import { minTouchTarget, spacing } from "@/theme";

import { QText } from "./text";

type Props = Omit<PressableProps, "children"> & {
  label: string;
  /** Short helper line under the label. */
  hint?: string;
  /** Current value shown before the chevron. */
  value?: string;
};

/** Navigation row with a chevron. At least 48dp tall. */
export function QLinkRow({ label, hint, value, style, ...props }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        props.accessibilityLabel ?? [label, value, hint].filter((x): x is string => !!x).join(", ")
      }
      style={(state) => [
        {
          minHeight: minTouchTarget,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing.md,
          paddingVertical: spacing.xs,
          opacity: state.pressed ? 0.7 : 1,
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      <View style={{ flex: 1 }}>
        <QText variant="label">{label}</QText>
        {hint ? (
          <QText variant="caption" tone="muted">
            {hint}
          </QText>
        ) : null}
      </View>
      {value ? <QText tone="muted">{value}</QText> : null}
      <QText tone="muted" importantForAccessibility="no" accessibilityElementsHidden>
        ›
      </QText>
    </Pressable>
  );
}

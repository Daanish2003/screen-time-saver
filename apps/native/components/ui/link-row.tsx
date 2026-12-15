import { Pressable, type PressableProps } from "react-native";

import { minTouchTarget, spacing } from "@/theme";

import { QText } from "./text";

type Props = Omit<PressableProps, "children"> & { label: string };

/** Navigation row with a chevron. At least 48dp tall. */
export function QLinkRow({ label, style, ...props }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? label}
      style={(state) => [
        {
          minHeight: minTouchTarget,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing.md,
          opacity: state.pressed ? 0.7 : 1,
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      <QText variant="label" style={{ flex: 1 }}>
        {label}
      </QText>
      <QText tone="muted" importantForAccessibility="no" accessibilityElementsHidden>
        ›
      </QText>
    </Pressable>
  );
}

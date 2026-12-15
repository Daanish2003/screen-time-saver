import { View } from "react-native";

import type { TrailNode, TrailState } from "@/lib/quest-map";
import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QText } from "./text";

const MARK: Record<TrailState, string> = { done: "✓", current: "•", upcoming: "", missed: "!" };

/** Vertical trail of today's goals. Each node is one TalkBack stop; the line is decorative. */
export function QTrail({ nodes }: { nodes: TrailNode[] }) {
  const { colors } = useQuestTheme();
  const fill = (s: TrailState) =>
    s === "done"
      ? colors.success
      : s === "current"
        ? colors.primary
        : s === "missed"
          ? colors.danger
          : colors.surfaceMuted;
  return (
    <View>
      {nodes.map((n, i) => (
        <View
          key={n.id}
          testID={`trail-${n.id}`}
          accessible
          accessibilityLabel={n.a11y}
          style={{ flexDirection: "row", gap: spacing.md, minHeight: 56 }}
        >
          <View style={{ alignItems: "center", width: 32 }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: radius.pill,
                backgroundColor: fill(n.state),
                borderWidth: 2,
                borderColor: n.state === "upcoming" ? colors.border : fill(n.state),
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <QText
                variant="label"
                style={{ color: n.state === "missed" ? colors.onDanger : colors.onPrimary }}
              >
                {MARK[n.state]}
              </QText>
            </View>
            {i < nodes.length - 1 ? (
              <View style={{ flex: 1, width: 4, backgroundColor: colors.trail }} />
            ) : null}
          </View>
          <View style={{ flex: 1, paddingBottom: spacing.md }}>
            <QText variant="label" tone={n.state === "upcoming" ? "muted" : "default"}>
              {n.title}
            </QText>
            <QText variant="caption" tone="muted">
              {n.detail}
            </QText>
          </View>
        </View>
      ))}
    </View>
  );
}

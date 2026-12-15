import { View } from "react-native";

import { QCard, QProgressBar, QText } from "@/components/ui";
import type { QuestStatus } from "@/lib/progress";
import { spacing } from "@/theme";

export function QuestList({ quests, title }: { quests: QuestStatus[]; title: string }) {
  return (
    <QCard style={{ gap: spacing.md }}>
      <QText variant="title" accessibilityRole="header">
        {title}
      </QText>
      {quests.map((q) => (
        <View
          key={q.id}
          testID={`quest-${q.id}`}
          accessible
          accessibilityLabel={`${q.title}, ${q.progress} of ${q.target} ${q.unit}${q.done ? ", done" : ""}`}
          style={{ gap: spacing.xs }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
            <QText style={{ flex: 1 }}>
              {q.done ? "✓ " : ""}
              {q.title}
            </QText>
            <QText tone="muted">
              {q.progress}/{q.target} {q.unit}
            </QText>
          </View>
          <QProgressBar
            fraction={q.target > 0 ? q.progress / q.target : 0}
            tone={q.done ? "success" : "primary"}
            label={`${q.title} progress`}
          />
        </View>
      ))}
    </QCard>
  );
}

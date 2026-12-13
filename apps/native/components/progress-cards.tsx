import { Card } from "heroui-native";
import { Text, View } from "react-native";

import type { QuestStatus } from "@/lib/progress";

export function QuestList({ quests, title }: { quests: QuestStatus[]; title: string }) {
  return (
    <Card variant="secondary" className="p-4 gap-3 mb-4">
      <Card.Title>{title}</Card.Title>
      {quests.map((q) => (
        <View key={q.id} testID={`quest-${q.id}`} className="flex-row justify-between">
          <Text className="text-foreground flex-1">
            {q.done ? "✓ " : ""}
            {q.title}
          </Text>
          <Text className="text-muted">
            {q.progress}/{q.target} {q.unit}
          </Text>
        </View>
      ))}
    </Card>
  );
}

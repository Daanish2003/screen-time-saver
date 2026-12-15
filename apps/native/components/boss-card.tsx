import { Card } from "heroui-native";
import { Text, View } from "react-native";

import type { BossStatus } from "@/lib/boss";

/** This week's boss: name, progress bar and reward. Self-contained; takes the evaluated status. */
export function BossCard({ boss }: { boss: BossStatus }) {
  const pct = Math.round((boss.progress / boss.target) * 100);
  return (
    <Card variant="secondary" className="p-4 gap-2 mb-4" testID="boss-card">
      <Card.Title>Weekly boss: {boss.name}</Card.Title>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: boss.target, now: boss.progress }}
        className="h-2 rounded-full bg-surface overflow-hidden"
      >
        <View style={{ width: `${pct}%` }} className="h-2 bg-accent" />
      </View>
      <Text testID="boss-status" className="text-muted">
        {boss.defeated
          ? `Defeated! +${boss.xp} XP, +${boss.points} Points`
          : `${boss.progress}/${boss.target} ${boss.unit} · reward ${boss.xp} XP, ${boss.points} Points`}
      </Text>
    </Card>
  );
}

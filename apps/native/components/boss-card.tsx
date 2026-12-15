import { QCard, QProgressBar, QText } from "@/components/ui";
import type { BossStatus } from "@/lib/boss";
import { spacing } from "@/theme";

/** This week's challenge (the weekly boss): name, progress bar and reward. Takes the evaluated status. */
export function BossCard({ boss }: { boss: BossStatus }) {
  return (
    <QCard testID="boss-card" style={{ gap: spacing.sm }}>
      <QText variant="title" accessibilityRole="header">
        Weekly challenge: {boss.name}
      </QText>
      <QProgressBar
        fraction={boss.target > 0 ? boss.progress / boss.target : 0}
        label={`${boss.name}, ${boss.progress} of ${boss.target} ${boss.unit}`}
      />
      <QText testID="boss-status" tone="muted">
        {boss.defeated
          ? `Done! +${boss.xp} XP, +${boss.points} Points`
          : `${boss.progress}/${boss.target} ${boss.unit} · reward ${boss.xp} XP, ${boss.points} Points`}
      </QText>
    </QCard>
  );
}

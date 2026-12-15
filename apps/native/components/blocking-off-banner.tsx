import { View } from "react-native";

import { QButton, QCard, QText } from "@/components/ui";
import { useBlockingHealth } from "@/lib/health-runtime";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../modules/blocker";

/** Loud banner shown on Home while the blocking service is off. */
export function BlockingOffBanner() {
  const { blockingOff } = useBlockingHealth();
  const { colors } = useQuestTheme();
  if (!blockingOff) return null;
  return (
    <QCard
      testID="blocking-off-banner"
      variant="alert"
      style={{ marginBottom: spacing.lg, gap: spacing.md }}
    >
      <View style={{ gap: spacing.xs }}>
        <QText variant="title" tone="default" style={{ color: colors.onDanger }}>
          Blocking is off
        </QText>
        <QText style={{ color: colors.onDanger }}>
          Apps are NOT being blocked. Tap to re-enable.
        </QText>
      </View>
      <QButton
        label="Re-enable blocking"
        accessibilityLabel="Blocking is off. Re-enable blocking"
        variant="ghost"
        onPress={() => Blocker.openAccessibilitySettings()}
        style={{ backgroundColor: colors.surface }}
      />
    </QCard>
  );
}

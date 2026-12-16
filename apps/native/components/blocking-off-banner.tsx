import { View } from "react-native";

import { QButton, QCard, QText } from "@/components/ui";
import { useBlockingHealth } from "@/lib/health-runtime";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../modules/blocker";

/** Compact neutral/indigo banner shown on Home while the blocking service is off. */
export function BlockingOffBanner() {
  const { blockingOff } = useBlockingHealth();
  const { colors } = useQuestTheme();
  if (!blockingOff) return null;
  return (
    <QCard
      testID="blocking-off-banner"
      variant="tinted"
      style={{
        marginBottom: spacing.md,
        gap: spacing.sm,
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        borderColor: colors.primary,
      }}
    >
      <View style={{ flex: 1, gap: spacing.xs }}>
        <QText variant="label" tone="onSecondary">
          Blocking is off
        </QText>
        <QText variant="caption" tone="onSecondary">
          Apps are not being blocked right now.
        </QText>
      </View>
      <QButton
        label="Re-enable blocking"
        accessibilityLabel="Blocking is off. Re-enable blocking"
        variant="primary"
        onPress={() => Blocker.reenableBlocking()}
      />
    </QCard>
  );
}

import { useRouter } from "expo-router";

import { QButton, QCard, QText } from "@/components/ui";
import { spacing } from "@/theme";

/** One card in place of the Blocker tools until the first Block exists: apps first, permissions after. */
export function BlockingSetupCard({ variant = "tinted" }: { variant?: "hero" | "tinted" }) {
  const router = useRouter();
  return (
    <QCard testID="blocking-setup" variant={variant} style={{ gap: spacing.md }}>
      <QText variant="title" accessibilityRole="header">
        Set up blocking
      </QText>
      <QText>
        Choose the apps that pull you away. Stillquest asks for Android permissions only once you
        have picked one.
      </QText>
      <QButton
        testID="blocking-setup-start"
        label="Choose apps to block"
        variant="primary"
        size={variant === "hero" ? "lg" : undefined}
        onPress={() => router.push("/apps")}
      />
    </QCard>
  );
}

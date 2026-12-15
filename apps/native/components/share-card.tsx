import { useRef, useState } from "react";
import { View } from "react-native";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";

import { Companion, QButton, QStatTile, QText } from "@/components/ui";
import { buildShareCard, type ShareScope, type ShareStats } from "@/lib/share-card";
import { reporter } from "@/lib/log";
import { radius, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

/** The card itself: design-system pieces on a fixed-width surface, rendered to a PNG on share. */
function CardFace({ scope, stats }: { scope: ShareScope; stats: ShareStats }) {
  const { colors } = useQuestTheme();
  const card = buildShareCard(scope, stats);
  return (
    <View
      accessible
      accessibilityLabel={card.a11y}
      style={{
        width: 320,
        padding: spacing.xl,
        gap: spacing.lg,
        alignItems: "center",
        borderRadius: radius.lg,
        backgroundColor: colors.background,
      }}
    >
      <Companion state="happy" size={96} />
      <QText variant="title" style={{ textAlign: "center" }}>
        {card.title}
      </QText>
      <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
        {card.stats.map((s) => (
          <QStatTile key={s.label} label={s.label} value={s.value} style={{ flexBasis: "100%" }} />
        ))}
      </View>
    </View>
  );
}

/** "Share" button plus an off-screen card. The image is made locally and handed to the system share sheet. */
export function ShareProgress({
  scope,
  stats,
  label = "Share",
  testID = "share-progress",
}: {
  scope: ShareScope;
  stats: ShareStats;
  label?: string;
  testID?: string;
}) {
  const ref = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const share = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (!(await Sharing.isAvailableAsync())) return setMessage("Sharing is not available here");
      const uri = await captureRef(ref, { format: "png", quality: 1, result: "tmpfile" });
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share progress" });
    } catch (e) {
      reporter("share-card")(e);
      setMessage("Could not share");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", left: -10000, top: 0 }}
      >
        <View ref={ref} collapsable={false}>
          <CardFace scope={scope} stats={stats} />
        </View>
      </View>
      <QButton testID={testID} label={label} variant="secondary" loading={busy} onPress={share} />
      {message ? <QText tone="muted">{message}</QText> : null}
    </>
  );
}

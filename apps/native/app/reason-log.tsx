// Reason log: recent Block events from the on-device database.
import { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { QCard, QText } from "@/components/ui";
import { reporter } from "@/lib/log";
import { useInstalledLabels } from "@/lib/use-installed-labels";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import type { BlockEventRow } from "../lib/block-events";
import { drainNativeEvents, recentBlockEvents } from "../lib/db";

export default function ReasonLog() {
  const [rows, setRows] = useState<BlockEventRow[]>([]);
  const insets = useSafeAreaInsets();
  const { colors } = useQuestTheme();
  const { labels, reload } = useInstalledLabels();

  useEffect(() => {
    reload();
    drainNativeEvents()
      .then(() => recentBlockEvents())
      .then(setRows)
      .catch(reporter("reason-log"));
  }, [reload]);

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        padding: spacing.xl,
        paddingBottom: spacing.xl + insets.bottom,
        gap: spacing.md,
      }}
      data={rows}
      keyExtractor={(r) => `${r.atMillis}-${r.pkg}`}
      ListEmptyComponent={
        <QCard variant="quiet">
          <QText testID="empty" tone="muted">
            No blocks yet. When you open a blocked app, the reason you give shows up here.
          </QText>
        </QCard>
      }
      renderItem={({ item }) => (
        <View
          accessible
          accessibilityLabel={`${labels[item.pkg] ?? item.pkg}, ${new Date(item.atMillis).toLocaleString()}, ${item.outcome === "CONTINUED" ? `continued: ${item.reason}` : "went back"}`}
          style={{ gap: spacing.xs }}
        >
          <QText variant="label">{labels[item.pkg] ?? item.pkg}</QText>
          <QText tone="muted">
            {new Date(item.atMillis).toLocaleString()} ·{" "}
            {item.outcome === "CONTINUED" ? `Continued: ${item.reason}` : "Went back"}
          </QText>
        </View>
      )}
    />
  );
}

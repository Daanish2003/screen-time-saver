// Simple Reason log: recent Block events from the on-device database.
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";

import type { BlockEventRow } from "../lib/block-events";
import { drainNativeEvents, recentBlockEvents } from "../lib/db";
import { reporter } from "@/lib/log";

export default function ReasonLog() {
  const [rows, setRows] = useState<BlockEventRow[]>([]);

  useEffect(() => {
    drainNativeEvents()
      .then(() => recentBlockEvents())
      .then(setRows)
      .catch(reporter("reason-log"));
  }, []);

  return (
    <View style={{ flex: 1, padding: 16, paddingTop: 56 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 12 }}>Reason log</Text>
      <FlatList
        data={rows}
        keyExtractor={(r) => `${r.atMillis}-${r.pkg}`}
        ListEmptyComponent={<Text testID="empty">No blocks yet</Text>}
        renderItem={({ item }) => (
          <Text style={{ paddingVertical: 6 }}>
            {new Date(item.atMillis).toLocaleString()} · {item.pkg} ·{" "}
            {item.outcome === "CONTINUED" ? `Continued: ${item.reason}` : "Went back"}
          </Text>
        )}
      />
    </View>
  );
}

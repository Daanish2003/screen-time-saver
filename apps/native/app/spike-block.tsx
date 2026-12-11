// SPIKE (throwaway): the React Native "block screen" that launchApp mode brings to the front.
// Reached via screen-time-saver://spike-block?pkg=<blocked package>
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import Blocker from "../modules/blocker";

export default function SpikeBlock() {
  const { pkg } = useLocalSearchParams<{ pkg?: string }>();
  const [n, setN] = useState(10);
  useEffect(() => {
    if (n <= 0) return;
    const id = setTimeout(() => setN((x) => x - 1), 1000);
    return () => clearTimeout(id);
  }, [n]);
  return (
    <View style={{ flex: 1, backgroundColor: "#1a0b0b", padding: 24, justifyContent: "center", gap: 16 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={{ color: "#fca5a5" }}>{pkg} · BLOCKED (React Native screen)</Text>
      <Text style={{ color: "#fff", fontSize: 30, fontWeight: "800" }}>You're 8 minutes over today.</Text>
      <Pressable onPress={() => Blocker.goHome()} style={{ backgroundColor: "#34d399", padding: 16, borderRadius: 14 }}>
        <Text style={{ textAlign: "center", fontWeight: "800" }}>Go back</Text>
      </Pressable>
      <Pressable
        disabled={n > 0}
        onPress={() => { if (pkg) Blocker.grantPass(pkg, 5); Blocker.goHome(); }}
        style={{ borderWidth: 1, borderColor: "#fff3", padding: 14, borderRadius: 14, opacity: n > 0 ? 0.3 : 1 }}
      >
        <Text style={{ color: "#fff", textAlign: "center" }}>{n > 0 ? `Wait ${n}s` : "Continue for 5 minutes"}</Text>
      </Pressable>
    </View>
  );
}

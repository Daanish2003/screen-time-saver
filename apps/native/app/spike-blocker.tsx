// SPIKE (throwaway) test panel for the Accessibility blocking device test.
// Open from the dev client at screen-time-saver://spike-blocker (or via adb, see SPIKE.md).
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import Blocker from "../modules/blocker";

type Mode = "overlay" | "launchApp" | "home";
const MODES: Mode[] = ["overlay", "launchApp", "home"];

export default function SpikeBlocker() {
  const [enabled, setEnabled] = useState(false);
  const [pkg, setPkg] = useState("com.android.chrome");
  const [mode, setMode] = useState<Mode>("overlay");
  const [events, setEvents] = useState<string[]>([]);

  const refresh = useCallback(() => {
    setEnabled(Blocker.isServiceEnabled());
    setEvents(Blocker.getEvents().slice(-60).reverse());
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, [refresh]);

  const apply = (nextMode: Mode, nextPkg: string) => Blocker.setConfig([nextPkg.trim()], nextMode);
  const Btn = ({ t, onPress }: { t: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={{ backgroundColor: "#2a2a35", padding: 12, borderRadius: 10, marginBottom: 8 }}>
      <Text style={{ color: "#fff" }}>{t}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#0a0a0f" }} contentContainerStyle={{ padding: 16, paddingTop: 56 }}>
      <Stack.Screen options={{ title: "Spike: blocker", headerShown: false }} />
      <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700" }}>Accessibility blocking spike</Text>
      <Text style={{ color: enabled ? "#34d399" : "#ff453a", marginVertical: 8 }}>
        Service enabled: {String(enabled)}
      </Text>
      <Btn t="1. Open Accessibility settings (enable the service)" onPress={() => Blocker.openAccessibilitySettings()} />
      <Btn t="1b. Open App info (Android 13+: ⋮ → Allow restricted settings)" onPress={() => Blocker.openAppDetails()} />
      <Text style={{ color: "#9ca3af", marginTop: 8 }}>Package to block</Text>
      <TextInput
        value={pkg}
        onChangeText={(v) => { setPkg(v); apply(mode, v); }}
        autoCapitalize="none"
        style={{ borderWidth: 1, borderColor: "#444", borderRadius: 8, padding: 10, color: "#fff", marginVertical: 8 }}
      />
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
        {MODES.map((m) => (
          <Pressable
            key={m}
            onPress={() => { setMode(m); apply(m, pkg); }}
            style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: mode === m ? "#34d399" : "#2a2a35" }}
          >
            <Text style={{ color: mode === m ? "#04130d" : "#fff", textAlign: "center" }}>{m}</Text>
          </Pressable>
        ))}
      </View>
      <Btn t="Save config (blocklist + mode)" onPress={() => apply(mode, pkg)} />
      <Btn t="Clear event log" onPress={() => { Blocker.clearEvents(); refresh(); }} />
      <Text style={{ color: "#9ca3af", marginTop: 8 }}>Event log (newest first; epoch ms, then event)</Text>
      {events.map((e, i) => (
        <Text key={i} style={{ color: e.includes("FAILED") ? "#ff453a" : "#d1d5db", fontFamily: "monospace", fontSize: 11 }}>{e}</Text>
      ))}
    </ScrollView>
  );
}

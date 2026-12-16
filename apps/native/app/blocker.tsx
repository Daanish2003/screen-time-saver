// Not a user screen: the owner's Blocker lives in (tabs)/blocking.tsx. Keep this file: the latency script uses it.
// Minimal Blocklist control. Deep link: stillquest://blocker?block=pkg1,pkg2 sets the Blocklist
// (used by scripts/measure-block-latency.sh). Debug builds only: release ignores it (lib/deep-link.ts).
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { acceptDeepLinkParams } from "../lib/deep-link";
import Blocker from "../modules/blocker";

const parse = (s: string) =>
  s
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

export default function BlockerScreen() {
  const params = useLocalSearchParams<{ block?: string; mode?: string }>();
  const { block, mode } = acceptDeepLinkParams(params, __DEV__);
  const [edited, setText] = useState<string | null>(null);
  const [stored] = useState(() => Blocker.getBlocklist().join(","));
  const text = edited ?? block ?? stored;
  const [enabled, setEnabled] = useState(() => Blocker.isServiceEnabled());

  useEffect(() => {
    if (block === undefined) return;
    Blocker.setBlocklist(parse(block));
  }, [block]);

  useEffect(() => {
    if (mode === "NORMAL" || mode === "FOCUS" || mode === "BEAST") Blocker.setMode(mode);
  }, [mode]);

  useEffect(() => {
    const id = setInterval(() => setEnabled(Blocker.isServiceEnabled()), 1500);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={{ flex: 1, padding: 16, paddingTop: 56, gap: 12 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={{ fontSize: 20, fontWeight: "700" }}>Blocklist</Text>
      <Text testID="service-status">Blocking service: {enabled ? "on" : "off"}</Text>
      <Pressable onPress={() => Blocker.reenableBlocking()}>
        <Text>Turn blocking on</Text>
      </Pressable>
      <Text>Package names, comma separated</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        autoCapitalize="none"
        style={{ borderWidth: 1, borderRadius: 8, padding: 10 }}
      />
      <Pressable onPress={() => Blocker.setBlocklist(parse(text))}>
        <Text>Save Blocklist</Text>
      </Pressable>
      <Text testID="saved">Saved: {Blocker.getBlocklist().join(", ") || "(empty)"}</Text>
      <Link href="/reason-log">Reason log</Link>
      <Text testID="events">
        Block outcomes: {Blocker.getBlockEvents().join(" | ") || "(none)"}
      </Text>
    </View>
  );
}

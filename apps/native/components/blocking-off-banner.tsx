import { Pressable, Text } from "react-native";

import { useBlockingHealth } from "@/lib/health-runtime";

import Blocker from "../modules/blocker";

/** Loud banner shown on Home while the blocking service is off. */
export function BlockingOffBanner() {
  const { blockingOff } = useBlockingHealth();
  if (!blockingOff) return null;
  return (
    <Pressable
      testID="blocking-off-banner"
      onPress={() => Blocker.openAccessibilitySettings()}
      style={{ backgroundColor: "#dc2626", padding: 16, borderRadius: 12, marginBottom: 16 }}
    >
      <Text style={{ color: "white", fontWeight: "800", fontSize: 18 }}>Blocking is off</Text>
      <Text style={{ color: "white" }}>Apps are NOT being blocked. Tap to re-enable.</Text>
    </Pressable>
  );
}

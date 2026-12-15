import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, PermissionsAndroid, Pressable, Text, View } from "react-native";

import { nextStep, ONBOARDING_STEPS, type Permissions, type StepId } from "@/lib/onboarding";

import Blocker from "../modules/blocker";

export const ONBOARDED_KEY = "onboarded";
const NOTIF = "android.permission.POST_NOTIFICATIONS" as const;

async function readPermissions(): Promise<Permissions> {
  return {
    usage: Blocker.isUsageAccessGranted(),
    overlay: Blocker.isOverlayGranted(),
    // Before Android 13 notifications need no runtime permission.
    notifications: await PermissionsAndroid.check(NOTIF),
  };
}

export default function Onboarding() {
  const router = useRouter();
  const [perms, setPerms] = useState<Permissions>({
    usage: false,
    overlay: false,
    notifications: false,
  });
  const refresh = useCallback(() => void readPermissions().then(setPerms), []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => sub.remove();
  }, [refresh]);

  const grant = async (id: StepId) => {
    if (id === "overlay") Blocker.openOverlaySettings();
    else if (id === "usage") Blocker.openUsageAccessSettings();
    else if ((await PermissionsAndroid.request(NOTIF)) === "never_ask_again")
      Linking.openSettings();
    refresh();
  };

  const current = nextStep(perms);
  const finish = () => {
    Blocker.setItem(ONBOARDED_KEY, "1");
    Blocker.startBlocking();
    router.replace("/");
  };

  return (
    <View style={{ flex: 1, padding: 20, paddingTop: 56, gap: 16 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={{ fontSize: 24, fontWeight: "700" }}>Set up blocking</Text>
      <Text>Three permissions, nothing else.</Text>
      {ONBOARDING_STEPS.map((s, i) => (
        <View key={s.id} style={{ gap: 6, opacity: perms[s.id] || s.id === current ? 1 : 0.5 }}>
          <Text style={{ fontWeight: "600" }}>
            {i + 1}. {s.title} {perms[s.id] ? "(done)" : ""}
          </Text>
          <Text>{s.disclosure}</Text>
          {s.id === current && (
            <Pressable
              testID={`grant-${s.id}`}
              onPress={() => grant(s.id)}
              style={{ backgroundColor: "#2563eb", padding: 12, borderRadius: 8 }}
            >
              <Text style={{ color: "white", textAlign: "center" }}>Grant {s.title}</Text>
            </Pressable>
          )}
        </View>
      ))}
      <Pressable
        testID="onboarding-done"
        onPress={finish}
        style={{ padding: 12, borderRadius: 8, borderWidth: 1 }}
      >
        <Text style={{ textAlign: "center" }}>{current ? "Skip for now" : "Done"}</Text>
      </Pressable>
    </View>
  );
}

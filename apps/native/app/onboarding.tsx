import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, PermissionsAndroid, View } from "react-native";

import { QButton, QText } from "@/components/ui";

import {
  nextStep,
  NO_PERMISSIONS,
  ONBOARDING_STEPS,
  type Permissions,
  type StepId,
} from "@/lib/onboarding";

import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../modules/blocker";

export const ONBOARDED_KEY = "onboarded";
const NOTIF = "android.permission.POST_NOTIFICATIONS" as const;

/** Everything a permission step needs; adding a StepId is one entry here plus its text in ONBOARDING_STEPS. */
const STEP_ACTIONS: Record<
  StepId,
  { isGranted: () => boolean | Promise<boolean>; open: () => void | Promise<void> }
> = {
  usage: {
    isGranted: () => Blocker.isUsageAccessGranted(),
    open: () => Blocker.openUsageAccessSettings(),
  },
  overlay: {
    isGranted: () => Blocker.isOverlayGranted(),
    open: () => Blocker.openOverlaySettings(),
  },
  notifications: {
    // Before Android 13 notifications need no runtime permission.
    isGranted: () => PermissionsAndroid.check(NOTIF),
    open: async () => {
      if ((await PermissionsAndroid.request(NOTIF)) === "never_ask_again") Linking.openSettings();
    },
  },
};

async function readPermissions(): Promise<Permissions> {
  const entries = await Promise.all(
    ONBOARDING_STEPS.map(async (s) => [s.id, await STEP_ACTIONS[s.id].isGranted()] as const),
  );
  return Object.fromEntries(entries) as Permissions;
}

export default function Onboarding() {
  const router = useRouter();
  const { colors } = useQuestTheme();
  const [perms, setPerms] = useState<Permissions>(NO_PERMISSIONS);
  const refresh = useCallback(() => void readPermissions().then(setPerms), []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => sub.remove();
  }, [refresh]);

  const grant = async (id: StepId) => {
    await STEP_ACTIONS[id].open();
    refresh();
  };

  const current = nextStep(perms);
  const finish = () => {
    Blocker.setItem(ONBOARDED_KEY, "1");
    Blocker.startBlocking();
    // Back to where the owner came from (the Apps list), or Today when opened cold.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <View
      style={{
        flex: 1,
        padding: spacing.xl,
        paddingTop: 56,
        gap: spacing.lg,
        backgroundColor: colors.background,
      }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <QText variant="title">Set up blocking</QText>
      <QText>Three permissions, nothing else.</QText>
      {ONBOARDING_STEPS.map((s, i) => (
        <View
          key={s.id}
          style={{ gap: spacing.xs, opacity: perms[s.id] || s.id === current ? 1 : 0.5 }}
        >
          <QText variant="label">
            {i + 1}. {s.title} {perms[s.id] ? "(done)" : ""}
          </QText>
          <QText>{s.disclosure}</QText>
          {s.id === current && (
            <QButton
              testID={`grant-${s.id}`}
              label={`Grant ${s.title}`}
              onPress={() => grant(s.id)}
            />
          )}
        </View>
      ))}
      <QButton
        testID="onboarding-done"
        variant="ghost"
        label={current ? "Skip for now" : "Done"}
        onPress={finish}
      />
    </View>
  );
}

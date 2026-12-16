import "@/global.css";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { HeroUINativeProvider } from "heroui-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { drainNativeEvents, drainNativeNudges, getDb } from "@/lib/db";
import { LAUNCH_MAX_MS, settleWithin } from "@/lib/launch";
import { watchDayState } from "@/lib/db/app-open";
import { mirrorStreakSoon } from "@/lib/db/streak";
import { mirrorBlocklist } from "@/lib/db/rules";
import { mirrorStoredSettings } from "@/lib/db/settings";
import { useBlockingHealth } from "@/lib/health-runtime";
import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../modules/blocker";
import { AREAS_SETUP_KEY, nextOnboardingStep } from "@/lib/area-onboarding";
import { reporter } from "@/lib/log";

// Keep the launch splash up until the database is open and migrated (never longer than LAUNCH_MAX_MS).
SplashScreen.preventAutoHideAsync().catch(() => {});

export const unstable_settings = {
  anchor: "(tabs)",
};

function StackLayout() {
  const router = useRouter();
  const { colors } = useQuestTheme();
  // Health check on every open (and on foreground / every few seconds while open).
  useBlockingHealth();
  useEffect(() => {
    // Areas first; blocker setup is offered after. Owners from before v4 skip the Area picker.
    const blockerDone = Blocker.getItem("onboarded") === "1";
    const step = nextOnboardingStep({
      areasDone: Blocker.getItem(AREAS_SETUP_KEY) === "1" || blockerDone,
      blockerDone,
    });
    if (step === "areas") router.push("/onboarding-areas");
    else if (step === "blocker") router.push("/onboarding");
  }, [router]);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding-areas" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
      <Stack.Screen name="schedules" options={{ title: "Schedules" }} />
      <Stack.Screen name="pause" options={{ title: "Pause blocking" }} />
      <Stack.Screen name="apps" options={{ title: "Apps" }} />
      <Stack.Screen name="focus" options={{ title: "Focus" }} />
      <Stack.Screen name="reason-log" options={{ title: "Reason log" }} />
      <Stack.Screen name="help" options={{ title: "Help" }} />
      <Stack.Screen name="rewards" options={{ title: "Rewards" }} />
    </Stack>
  );
}

export default function Layout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    settleWithin(getDb(), LAUNCH_MAX_MS).then(() => {
      setReady(true);
      SplashScreen.hideAsync().catch(() => {});
    });
  }, []);

  // On app open: move Block events from the native queue into SQLite.
  useEffect(() => {
    drainNativeEvents().catch(reporter("_layout"));
    drainNativeNudges().catch(reporter("_layout"));
    mirrorBlocklist().catch(reporter("_layout"));
    mirrorStoredSettings().catch(reporter("_layout"));
    // A day rollover while the app is open changes the Streak: re-mirror when it comes back to the front.
    const sub = AppState.addEventListener("change", (s) => s === "active" && mirrorStreakSoon());
    const stopDay = watchDayState((cb) => {
      const s = AppState.addEventListener("change", (state) => state === "active" && cb());
      return () => s.remove();
    });
    return () => {
      sub.remove();
      stopDay();
    };
  }, []);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <HeroUINativeProvider>
          <StackLayout />
        </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

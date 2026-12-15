import "@/global.css";
import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { HeroUINativeProvider } from "heroui-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { AppThemeProvider } from "@/contexts/app-theme-context";
import { drainNativeEvents, drainNativeNudges } from "@/lib/db";
import { watchDayState } from "@/lib/db/app-open";
import { mirrorStreakSoon } from "@/lib/db/streak";
import { mirrorBlocklist } from "@/lib/db/rules";
import { mirrorStoredSettings } from "@/lib/db/settings";
import { useBlockingHealth } from "@/lib/health-runtime";

import Blocker from "../modules/blocker";
import { reporter } from "@/lib/log";

export const unstable_settings = {
  anchor: "(tabs)",
};

function StackLayout() {
  const router = useRouter();
  // Health check on every open (and on foreground / every few seconds while open).
  useBlockingHealth();
  useEffect(() => {
    if (Blocker.getItem("onboarded") !== "1") router.push("/onboarding");
  }, [router]);
  return (
    <Stack screenOptions={{}}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
      <Stack.Screen name="schedules" options={{ title: "Schedules and Pause" }} />
    </Stack>
  );
}

export default function Layout() {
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

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <AppThemeProvider>
          <HeroUINativeProvider>
            <StackLayout />
          </HeroUINativeProvider>
        </AppThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

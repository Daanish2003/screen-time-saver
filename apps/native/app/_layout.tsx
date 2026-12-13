import "@/global.css";
import { Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { HeroUINativeProvider } from "heroui-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { AppThemeProvider } from "@/contexts/app-theme-context";
import { drainNativeEvents } from "@/lib/db";
import { useBlockingHealth } from "@/lib/health-runtime";

import Blocker from "../modules/blocker";

export const unstable_settings = {
  anchor: "(drawer)",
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
      <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ title: "Modal", presentation: "modal" }} />
    </Stack>
  );
}

export default function Layout() {
  // On app open: move Block events from the native queue into SQLite.
  useEffect(() => {
    drainNativeEvents().catch(() => {});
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

import { useFocusEffect, useRouter } from "expo-router";
import { Card } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Container } from "@/components/container";
import { ThemeToggle } from "@/components/theme-toggle";
import { runHealthCheck } from "@/lib/health-runtime";

import Blocker from "../../modules/blocker";

export default function You() {
  const router = useRouter();
  const [status, setStatus] = useState({ off: false, beat: null as number | null });
  useFocusEffect(
    useCallback(() => {
      setStatus({ off: runHealthCheck().blockingOff, beat: Blocker.getHeartbeat() });
    }, []),
  );
  const link = (label: string, href: "/reason-log" | "/onboarding" | "/schedules") => (
    <Pressable
      key={href}
      testID={`link-${href.slice(1)}`}
      onPress={() => router.push(href)}
      className="flex-row justify-between py-2"
    >
      <Text className="text-foreground">{label}</Text>
      <Text className="text-muted">›</Text>
    </Pressable>
  );
  return (
    <Container className="p-6">
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-3xl font-bold text-foreground">You</Text>
        <ThemeToggle />
      </View>
      <Card variant="secondary" className="p-4 mb-4">
        <Card.Title>Blocking status</Card.Title>
        <Text className="text-foreground">{status.off ? "Off" : "On"}</Text>
        <Text className="text-muted">
          Last heartbeat: {status.beat ? new Date(status.beat).toLocaleTimeString() : "never"}
        </Text>
      </Card>
      <Card variant="secondary" className="p-4">
        {link("Schedules and Pause", "/schedules")}
        {link("Reason log", "/reason-log")}
        {link("Permissions setup", "/onboarding")}
      </Card>
    </Container>
  );
}

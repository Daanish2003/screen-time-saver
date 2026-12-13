import { Card } from "heroui-native";
import { Text } from "react-native";

import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { Container } from "@/components/container";

export default function Home() {
  return (
    <Container className="p-6">
      <BlockingOffBanner />
      <Text className="text-4xl font-bold text-foreground mb-4">Screen Time Saver</Text>
      <Card variant="secondary" className="p-6">
        <Card.Title>Local-first</Card.Title>
        <Text className="text-muted">Everything lives on this phone. No server, no account.</Text>
      </Card>
    </Container>
  );
}

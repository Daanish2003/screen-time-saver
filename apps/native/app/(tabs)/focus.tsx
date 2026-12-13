import { Card } from "heroui-native";
import { Text } from "react-native";

import { Container } from "@/components/container";

export default function Focus() {
  return (
    <Container className="p-6">
      <Text className="text-3xl font-bold text-foreground mb-4">Focus</Text>
      <Card variant="secondary" className="p-4">
        <Card.Title>Focus Sessions and Beast Mode</Card.Title>
        <Text className="text-muted">Coming soon.</Text>
      </Card>
    </Container>
  );
}

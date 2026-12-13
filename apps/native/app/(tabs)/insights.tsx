import { Card } from "heroui-native";
import { Text } from "react-native";

import { Container } from "@/components/container";

export default function Insights() {
  return (
    <Container className="p-6">
      <Text className="text-3xl font-bold text-foreground mb-4">Insights</Text>
      <Card variant="secondary" className="p-4">
        <Card.Title>7-day chart, reasons, Unprotected gaps</Card.Title>
        <Text className="text-muted">Coming soon.</Text>
      </Card>
    </Container>
  );
}

import { useRouter } from "expo-router";

import { QCard, QLinkRow } from "@/components/ui";

/** The things logged each day outside the Habit checklist. Reached from Today, not from You. */
export function DailyLogs() {
  const router = useRouter();
  return (
    <QCard testID="daily-logs">
      <QLinkRow
        testID="link-journal"
        label="Journal"
        hint="One private entry a day"
        onPress={() => router.push("/journal")}
      />
      <QLinkRow
        testID="link-sleep"
        label="Sleep"
        hint="Log last night, plus an optional Wind down"
        onPress={() => router.push("/sleep")}
      />
      <QLinkRow
        testID="link-reading"
        label="Reading"
        hint="Books, pages or minutes a day"
        onPress={() => router.push("/reading")}
      />
    </QCard>
  );
}

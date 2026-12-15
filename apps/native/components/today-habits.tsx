import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";

import { QButton, QCard, QText } from "@/components/ui";
import { reporter } from "@/lib/log";
import { useHabitsData } from "@/lib/use-habits-data";
import { minTouchTarget, spacing } from "@/theme";

/** Identity line and today's Habits as a checklist. Tap logs; long-press logs the Starter version. */
export function TodayHabits() {
  const router = useRouter();
  const { loaded, identity, today, log, reviewDue } = useHabitsData();
  if (!loaded) return null;

  return (
    <QCard testID="today-habits" style={{ gap: spacing.md }}>
      {identity ? (
        <QText variant="title" accessibilityRole="header">
          {identity.text}
        </QText>
      ) : (
        <QText variant="title" accessibilityRole="header">
          Who do you want to become?
        </QText>
      )}
      {today.length === 0 ? (
        <QText tone="muted">
          {identity ? "No Habits today." : "Pick an Identity and add your first Habit."}
        </QText>
      ) : (
        today.map(({ habit, status }) => (
          <View key={habit.id} style={{ gap: spacing.xs }}>
            <Pressable
              testID={`habit-${habit.id}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: status.doneToday }}
              accessibilityLabel={`${habit.name}, ${status.streak} day streak${status.doneToday ? ", done" : ""}`}
              accessibilityHint="Tap to log. Long press to log the Starter version."
              disabled={status.doneToday}
              onPress={() => log(habit.id, "full").catch(reporter("habits"))}
              onLongPress={() => log(habit.id, "starter").catch(reporter("habits"))}
              style={{
                minHeight: minTouchTarget,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
              }}
            >
              <QText>{status.doneToday ? "✓" : "○"}</QText>
              <View style={{ flex: 1 }}>
                <QText>{habit.name}</QText>
                <QText tone="muted">Starter: {habit.starter}</QText>
              </View>
              <QText tone="muted">{status.streak}d</QText>
            </Pressable>
            {status.recoveryPrompt ? (
              <QText testID={`recovery-${habit.id}`} tone="muted">
                {status.recoveryPrompt}
              </QText>
            ) : null}
            <QButton
              label="Details"
              variant="ghost"
              accessibilityLabel={`${habit.name} details`}
              onPress={() => router.push(`/habit/${habit.id}`)}
            />
          </View>
        ))
      )}
      {today.length > 0 ? (
        <QButton
          testID="weekly-review-link"
          label="Weekly review"
          variant={reviewDue ? "primary" : "ghost"}
          onPress={() => router.push("/weekly-review")}
        />
      ) : null}
      <QButton
        testID="habit-new"
        label="New Habit"
        variant="secondary"
        onPress={() => router.push("/habit/new")}
      />
    </QCard>
  );
}

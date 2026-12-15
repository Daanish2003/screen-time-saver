import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { IntentCheckin } from "@/components/intent-checkin";
import { TodayHabits } from "@/components/today-habits";
import { QButton, QLoading, QPlayerStrip, QScreen, QToast, QSkeletonCard } from "@/components/ui";
import { useHomeData } from "@/lib/use-home-data";
import { useProgressTab } from "@/lib/use-progress-tab";
import { spacing } from "@/theme";

/** Today: Identity, one "Next up" hero, the Habit checklist, the player strip (Rank, Level, XP, Streak), and the urge link. */
export default function Home() {
  const router = useRouter();
  const { loaded, progress } = useHomeData();
  const tab = useProgressTab();
  const [toast, setToast] = useState<string | null>(null);

  if (!loaded) {
    return (
      <QScreen>
        <QLoading />
        <QSkeletonCard />
        <QSkeletonCard lines={3} />
      </QScreen>
    );
  }

  const streak = progress?.streak ?? 0;
  const level = progress?.level;
  return (
    <QScreen overlay={<QToast message={toast} onHide={() => setToast(null)} />}>
      <BlockingOffBanner />
      <IntentCheckin />
      <TodayHabits onXp={setToast} />
      {progress && level ? (
        <QPlayerStrip
          testID="home-strip"
          level={level.level}
          intoLevel={level.intoLevel}
          forNext={level.forNext}
          streak={streak}
          stats={tab?.stats}
        />
      ) : null}
      <View style={{ alignItems: "center", paddingTop: spacing.sm }}>
        <QButton
          testID="urge-link"
          label="I have an urge"
          variant="ghost"
          style={{ borderWidth: 0 }}
          onPress={() => router.push("/urge")}
        />
      </View>
    </QScreen>
  );
}

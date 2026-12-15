import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import { Companion, QCard, QLinkRow, QPlayerStrip, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { refreshProgress } from "@/lib/db/progress";
import { getIdentity, type Identity } from "@/lib/habit-store";
import { reporter } from "@/lib/log";
import type { ProgressResult } from "@/lib/progress";
import { spacing } from "@/theme";

/** You, in four sections: Identity and Mo, Rewards, Settings, Help. */
export default function You() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressResult | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  useFocusEffect(
    useCallback(() => {
      refreshProgress().then(setProgress).catch(reporter("you"));
      habitDb().then(getIdentity).then(setIdentity).catch(reporter("you"));
    }, []),
  );
  const level = progress?.level;
  return (
    <QScreen title="You">
      <QCard testID="you-identity" style={{ alignItems: "center", gap: spacing.md }}>
        <Companion state="idle" size={96} />
        <QText variant="title" style={{ textAlign: "center" }} accessibilityRole="header">
          {identity?.text ?? "Who do you want to become?"}
        </QText>
      </QCard>

      {level ? (
        <QPlayerStrip
          testID="you-status"
          level={level.level}
          intoLevel={level.intoLevel}
          forNext={level.forNext}
        />
      ) : null}

      <QCard>
        <QLinkRow
          testID="link-rewards"
          label="Rewards"
          hint="Points, Badges, Weekly challenge, Quests"
          value={progress ? `${progress.points} Points` : undefined}
          onPress={() => router.push("/rewards")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-journal"
          label="Journal"
          hint="One private entry a day"
          onPress={() => router.push("/journal")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-settings"
          label="Settings"
          hint="Screen-time goal, Passes, Nudges, backup"
          onPress={() => router.push("/settings")}
        />
      </QCard>

      <QCard>
        <QLinkRow
          testID="link-help"
          label="Help"
          hint="What Streak, XP, Points, Pass, Starter and Cue mean"
          onPress={() => router.push("/help")}
        />
      </QCard>
    </QScreen>
  );
}

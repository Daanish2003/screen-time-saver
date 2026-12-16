import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { BlockingSetupCard } from "@/components/blocking-setup-card";
import { BlockingOffBanner } from "@/components/blocking-off-banner";
import { QButton, QCard, QLinkRow, QScreen, QText } from "@/components/ui";
import { currentProgram } from "@/lib/db/reset";
import { needsBlockingSetup } from "@/lib/first-run";
import { formatRemaining, remainingMillis } from "@/lib/focus";
import { useFocusSession } from "@/lib/focus-runtime";
import { useBlockingHealth } from "@/lib/health-runtime";
import { reporter } from "@/lib/log";
import { programState } from "@/lib/reset";
import { parsePause } from "@/lib/schedules";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

import Blocker from "../../modules/blocker";

/**
 * The Blocker tab: status (with the only Pause entry), one hero Start Focus card, then a list of
 * the places that manage blocking. Each row opens its own screen.
 */
export default function BlockerTab() {
  const router = useRouter();
  const { blockingOff } = useBlockingHealth();
  const { session, now } = useFocusSession();
  const [paused, setPaused] = useState(false);
  const [reset, setReset] = useState<string | null>(null);
  const [noBlocks, setNoBlocks] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setNoBlocks(needsBlockingSetup(Blocker.getBlocklist().length));
      setPaused(parsePause(Blocker.getPause()) !== null);
      currentProgram()
        .then((c) => {
          if (!c) return setReset(null);
          const s = programState(c.program, c.days, dayOf(Date.now()));
          setReset(`Day ${s.dayNumber} of ${s.length}`);
        })
        .catch(reporter("blocker-tab"));
    }, []),
  );

  const statusText = paused ? "Paused" : blockingOff ? "Off" : "On";
  return (
    <QScreen title="Blocker">
      <BlockingOffBanner />

      {noBlocks ? <BlockingSetupCard variant="hero" /> : null}

      {noBlocks ? null : (
        <QCard
          testID="blocker-status"
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
        >
          <View style={{ flex: 1 }}>
            <QText variant="label">Blocking status</QText>
            <QText
              testID="blocker-status-value"
              tone={blockingOff && !paused ? "danger" : "default"}
            >
              {statusText}
            </QText>
          </View>
          <QButton
            testID="pause-entry"
            label={paused ? "Resume" : "Pause"}
            accessibilityLabel={
              paused ? "Open Pause settings to resume blocking" : "Pause blocking"
            }
            variant="ghost"
            onPress={() => router.push("/pause")}
          />
        </QCard>
      )}

      {noBlocks ? null : (
        <QCard testID="start-focus" variant="hero" style={{ gap: spacing.md }}>
          {session ? (
            <>
              <QText variant="label">
                {session.mode === "BEAST" ? "Beast Mode running" : "Focus running"}
              </QText>
              <QText
                variant="display"

                accessibilityLabel={`${formatRemaining(remainingMillis(session, now))} remaining`}
              >
                {formatRemaining(remainingMillis(session, now))}
              </QText>
              <QButton
                testID="focus-open"
                label="Open session"
                variant="primary"
                size="lg"
                onPress={() => router.push("/focus")}
              />
            </>
          ) : (
            <>
              <QText variant="title" accessibilityRole="header">
                Start Focus
              </QText>
              <QText>
                A Focus Session blocks your whole Blocklist for a set time, with no Passes.
              </QText>
              <QButton
                testID="focus-start"
                label="Start Focus"
                variant="primary"
                size="lg"
                onPress={() => router.push("/focus")}
              />
            </>
          )}
        </QCard>
      )}

      <QCard style={{ gap: spacing.xs }}>
        <QLinkRow
          testID="link-apps"
          label="Apps"
          hint="Blocklist, Limits, Groups and apps that are never blocked"
          onPress={() => router.push("/apps")}
        />
        <QLinkRow
          testID="link-site-blocking"
          label="Websites"
          hint="Block sites in any browser with a VPN on this phone"
          onPress={() => router.push("/site-blocking")}
        />
        <QLinkRow
          testID="link-schedules"
          label="Schedules"
          hint="Block apps completely at set times"
          onPress={() => router.push("/schedules")}
        />
        <QLinkRow
          testID="link-reset"
          label="Reset programs"
          hint="A guided stretch away from one habit"
          value={reset ?? undefined}
          onPress={() => router.push(reset ? "/reset" : "/reset-start")}
        />
        <QLinkRow
          testID="link-reason-log"
          label="Reason log"
          hint="Why you opened blocked apps"
          onPress={() => router.push("/reason-log")}
        />
      </QCard>
    </QScreen>
  );
}

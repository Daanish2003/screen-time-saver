import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { useQuestTheme } from "@/theme/use-theme";

import { companionStateFor, rewardEvents, type RewardSnapshot } from "./companion";
import { feedbackFor, type HapticCue } from "./feedback";
import type { ProgressResult } from "./progress";
import { playSound } from "./sound";
import type { BlockEventRow, SessionRecordRow } from "./wire";

const CELEBRATE_MS = 6_000;
const NOW_TICK_MS = 60_000;

function playHaptic(cue: HapticCue) {
  if (cue === "none" || Platform.OS === "web") return;
  if (cue === "success") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else {
    void Haptics.impactAsync(
      cue === "medium" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
    );
  }
}

export interface UseCompanionStateInput {
  progress: ProgressResult | null;
  blocks?: BlockEventRow[];
  sessions?: SessionRecordRow[];
  onBlockScreen?: boolean;
  /** Owner or system says no sound. Defaults to false. */
  silent?: boolean;
}

/**
 * Companion mood from Progress and recent events. Fires haptics (and sound) once when a
 * level-up, new badge or finished session appears after the first load.
 */
export function useCompanionState(input: UseCompanionStateInput) {
  const { reduceMotion } = useQuestTheme();
  const { progress, blocks = [], sessions = [], onBlockScreen, silent = false } = input;
  const prev = useRef<RewardSnapshot | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  // Impure clock reads stay out of render: seed once, then tick so the mood keeps up with time.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), NOW_TICK_MS);
    return () => clearInterval(t);
  }, []);

  const level = progress?.level.level;
  const badgeKey = progress?.newBadges.join(",") ?? "";
  const finished = sessions.filter((s) => s.outcome === "COMPLETED").length;

  useEffect(() => {
    if (level === undefined) return;
    const badges = prev.current?.badges ?? [];
    const next: RewardSnapshot = {
      level,
      badges: [...badges, ...(badgeKey ? badgeKey.split(",") : [])],
      finishedSessions: finished,
    };
    const events = rewardEvents(prev.current, next);
    prev.current = next;
    if (events.length === 0) return;
    for (const e of events) {
      const cue = feedbackFor(e, { silent, reduceMotion });
      playHaptic(cue.haptic);
      playSound(cue.sound);
    }
    setCelebrating(true);
    const t = setTimeout(() => setCelebrating(false), CELEBRATE_MS);
    return () => clearTimeout(t);
  }, [level, badgeKey, finished, silent, reduceMotion]);

  return companionStateFor({
    now,
    streak: progress?.streak ?? 0,
    blocks,
    sessions,
    celebrating,
    onBlockScreen,
  });
}

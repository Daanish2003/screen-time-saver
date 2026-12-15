/**
 * Haptics and sound policy for rewards. Pure: the caller supplies system settings and plays the
 * returned cue. Silent mode mutes sound only; reduced motion softens haptics to a single light tap.
 */
import type { RewardEvent } from "./companion";

export type HapticCue = "none" | "light" | "medium" | "success";
export type SoundCue = "none" | "level-up" | "badge" | "chime";

export interface FeedbackSettings {
  /** Device is silent / vibrate-only, or the owner turned sound off. */
  silent: boolean;
  reduceMotion: boolean;
  /** Defaults to true. */
  hapticsEnabled?: boolean;
}

const CUES: Record<RewardEvent, { haptic: HapticCue; sound: SoundCue }> = {
  LEVEL_UP: { haptic: "success", sound: "level-up" },
  BADGE: { haptic: "success", sound: "badge" },
  SESSION_FINISHED: { haptic: "medium", sound: "chime" },
};

export function feedbackFor(
  event: RewardEvent,
  s: FeedbackSettings,
): { haptic: HapticCue; sound: SoundCue } {
  const cue = CUES[event];
  const haptic: HapticCue =
    s.hapticsEnabled === false ? "none" : s.reduceMotion ? "light" : cue.haptic;
  return { haptic, sound: s.silent ? "none" : cue.sound };
}

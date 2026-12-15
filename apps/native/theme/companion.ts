import { motion } from "./motion";

export type CompanionState = "idle" | "happy" | "breathing" | "celebrating";

export type CompanionAnimation = {
  /** Whether anything moves at all. */
  animated: boolean;
  /** Body scale oscillates between 1 and this. */
  scaleTo: number;
  /** Vertical bounce in dp (0 = none). */
  bounce: number;
  /** One cycle in ms. */
  cycleMs: number;
  /** Which face to draw. */
  face: "calm" | "smile" | "joy";
};

const SPEC: Record<CompanionState, Omit<CompanionAnimation, "animated">> = {
  idle: { scaleTo: 1.02, bounce: 0, cycleMs: 2400, face: "calm" },
  happy: { scaleTo: 1.05, bounce: 4, cycleMs: 900, face: "smile" },
  breathing: { scaleTo: 1.12, bounce: 0, cycleMs: motion.duration.breath * 2, face: "calm" },
  celebrating: { scaleTo: 1.1, bounce: 12, cycleMs: 600, face: "joy" },
};

/** Animation for a companion state. Reduced motion yields a still fox that keeps the state's face. */
export function companionAnimation(
  state: CompanionState,
  reduceMotion: boolean,
): CompanionAnimation {
  const s = SPEC[state];
  if (reduceMotion) return { ...s, animated: false, scaleTo: 1, bounce: 0 };
  return { ...s, animated: true };
}

export const COMPANION_LABELS: Record<CompanionState, string> = {
  idle: "Mo the fox, resting",
  happy: "Mo the fox, happy",
  breathing: "Mo the fox, breathing slowly with you",
  celebrating: "Mo the fox, celebrating",
};

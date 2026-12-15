export const motion = {
  duration: { fast: 150, base: 250, slow: 500, breath: 4000 },
  spring: { damping: 16, stiffness: 180 },
} as const;

/** Duration to use: reduced motion collapses every animation to instant. */
export function durationFor(ms: number, reduceMotion: boolean) {
  return reduceMotion ? 0 : ms;
}

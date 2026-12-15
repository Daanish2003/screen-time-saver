export type StepId = "usage" | "overlay" | "notifications";

export const ONBOARDING_STEPS: { id: StepId; title: string; disclosure: string }[] = [
  {
    id: "usage",
    title: "Usage access",
    disclosure:
      "Lets Stillquest see which app is in front, and for how long, so it knows when to block and can check your Limits. It never reads what is on your screen.",
  },
  {
    id: "overlay",
    title: "Display over other apps",
    disclosure:
      "Lets Stillquest draw the block screen on top of an app you chose to block. It is used for nothing else.",
  },
  {
    id: "notifications",
    title: "Notifications",
    disclosure:
      "Shows a quiet status notification so you can see whether blocking is on or off, and turn it back on with one tap.",
  },
];

export type Permissions = Record<StepId, boolean>;

/** Nothing granted yet: the state before the first check. */
export const NO_PERMISSIONS: Permissions = { usage: false, overlay: false, notifications: false };

export function nextStep(p: Permissions): StepId | null {
  return ONBOARDING_STEPS.find((s) => !p[s.id])?.id ?? null;
}

export type StepId = "accessibility" | "notifications" | "usage";

export const ONBOARDING_STEPS: { id: StepId; title: string; disclosure: string }[] = [
  {
    id: "accessibility",
    title: "Accessibility Service",
    disclosure:
      "Screen Time Saver uses Android's Accessibility Service only to know which app is in front, so it can show the block screen. It only reads which app is in front: never screen content, text or taps.",
  },
  {
    id: "notifications",
    title: "Notifications",
    disclosure: "Lets the app warn you loudly whenever blocking is switched off.",
  },
  {
    id: "usage",
    title: "Usage access",
    disclosure: "Lets the app read how long you spend in each app, to check your Limits.",
  },
];

export type Permissions = Record<StepId, boolean>;

export function nextStep(p: Permissions): StepId | null {
  return ONBOARDING_STEPS.find((s) => !p[s.id])?.id ?? null;
}

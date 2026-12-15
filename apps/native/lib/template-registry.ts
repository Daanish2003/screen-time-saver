/**
 * The one template registry (SPEC-v4 sections 5, 7 and 9), keyed by Area. To add a template, add it
 * to its data list below and, if it has a picker, to that Area's card; the New Habit picker and
 * first-run onboarding read it from here. Data only: the stores that create the Habits import it.
 */
import type { AreaId } from "./areas";
import type { MeasurementInput } from "./measurement-store";
import { NOT_A_MEDICAL_DEVICE } from "./weight";

// ---- onboarding templates (one editable starting point per default Area) --------------------

export interface HabitTemplate {
  name: string;
  starter: string;
  full: string;
}

/** Editable starting points per default Area. Starters are the 2-minute form. */
const ONBOARDING: Record<AreaId, HabitTemplate[]> = {
  body: [
    {
      name: "Move my body",
      starter: "Put on my shoes",
      full: "Walk or work out for 20 minutes",
    },
    {
      name: "Drink water",
      starter: "Drink one glass",
      full: "Drink eight glasses",
    },
    {
      name: "Wind down",
      starter: "Put my phone down",
      full: "Lights out at my bedtime",
    },
  ],
  mind: [
    {
      name: "Meditate",
      starter: "Sit and breathe for 1 minute",
      full: "Meditate for 10 minutes",
    },
    {
      name: "Write in my journal",
      starter: "Write one line",
      full: "Write the day's entry",
    },
    { name: "Read", starter: "Read one page", full: "Read for 20 minutes" },
  ],
  craft: [
    {
      name: "Write",
      starter: "Write one sentence",
      full: "Write my daily words",
    },
    {
      name: "Practise a skill",
      starter: "Practise for 2 minutes",
      full: "Practise for 30 minutes",
    },
    {
      name: "Deep work",
      starter: "Open the project",
      full: "One 25-minute Focus Session",
    },
  ],
  people: [
    {
      name: "Start a conversation",
      starter: "Say hello to one person",
      full: "Start one real conversation",
    },
    {
      name: "Reach out",
      starter: "Think of someone",
      full: "Message or call someone",
    },
  ],
  money: [
    {
      name: "Note my spending",
      starter: "Look at today's spending",
      full: "Write down today's spending",
    },
    {
      name: "No-spend day",
      starter: "Skip one purchase",
      full: "Spend nothing today",
    },
  ],
};

/** A template for an Area of the owner's own. */
export const CUSTOM_AREA_TEMPLATE: HabitTemplate = {
  name: "My new Habit",
  starter: "Do the first two minutes",
  full: "Do the full version",
};

// ---- Body templates -------------------------------------------------------------------------

const EVERY_DAY = "1234567";

export interface BodyTemplate {
  id: string;
  kind: "weigh-in" | "waist" | "eating" | "number" | "workout";
  name: string;
  starter: string;
  full: string;
  /** Days of the week the Habit is active (1 = Monday). */
  activeDays: string;
  /** The number it logs, when it has one; weight takes the owner's unit. */
  measurement?: MeasurementInput;
}

export const BODY_TEMPLATES: BodyTemplate[] = [
  {
    id: "weigh-in",
    kind: "weigh-in",
    name: "Weigh in",
    starter: "Step on the scale once",
    full: "Weigh in and log the number",
    activeDays: EVERY_DAY,
    measurement: {
      unit: "kg",
      cadence: "weekly",
      direction: "maintain",
      target: null,
    },
  },
  {
    id: "waist",
    kind: "waist",
    name: "Waist",
    starter: "Measure once",
    full: "Measure and log the number",
    activeDays: EVERY_DAY,
    measurement: {
      unit: "cm",
      cadence: "weekly",
      direction: "maintain",
      target: null,
    },
  },
  // Manual numbers: no sensors, no new permission (SPEC-v4 section 9).
  {
    id: "water",
    kind: "number",
    name: "Water",
    starter: "Drink one glass",
    full: "Reach my glasses for the day",
    activeDays: EVERY_DAY,
    measurement: {
      unit: "glasses",
      cadence: "daily",
      direction: "up",
      target: null,
    },
  },
  {
    id: "steps",
    kind: "number",
    name: "Steps",
    starter: "Enter today's steps",
    full: "Reach my step goal",
    activeDays: EVERY_DAY,
    measurement: {
      unit: "steps",
      cadence: "daily",
      direction: "up",
      target: null,
    },
  },
  {
    id: "workout",
    kind: "workout",
    name: "Workout",
    starter: "Move for 5 minutes",
    full: "Log my workout minutes and type",
    activeDays: EVERY_DAY,
    measurement: {
      unit: "min",
      cadence: "daily",
      direction: "up",
      target: null,
    },
  },
  {
    id: "protein-breakfast",
    kind: "eating",
    name: "Protein at breakfast",
    starter: "Add one egg or a yoghurt",
    full: "A protein-rich breakfast",
    activeDays: EVERY_DAY,
  },
  {
    id: "no-sugary-drinks",
    kind: "eating",
    name: "No sugary drinks",
    starter: "Swap one drink for water",
    full: "No sugary drinks today",
    activeDays: EVERY_DAY,
  },
  {
    id: "eating-window",
    kind: "eating",
    name: "Eating window",
    starter: "Stop eating 30 minutes earlier",
    full: "Eat inside my chosen window",
    activeDays: EVERY_DAY,
  },
  {
    id: "cook-at-home",
    kind: "eating",
    name: "Cook at home",
    starter: "Prepare one simple thing",
    full: "Cook one meal at home",
    activeDays: EVERY_DAY,
  },
  {
    id: "walk-20",
    kind: "eating",
    name: "Walk 20 minutes",
    starter: "Walk for 2 minutes",
    full: "Walk for 20 minutes",
    activeDays: EVERY_DAY,
  },
];

// ---- Craft, People and Money templates ------------------------------------------------------

/** Shown wherever Money Habits appear. Tracking only: no budgets, no advice. */
export const MONEY_COPY =
  "Money here is tracking only. Stillquest sets no budgets and gives no financial advice.";

export interface CpmTemplate {
  id: "deep-work" | "skill-practice" | "reach-out" | "no-spend" | "spending";
  areaId: "craft" | "people" | "money";
  name: string;
  starter: string;
  full: string;
  measurement?: MeasurementInput;
}

export const CPM_TEMPLATES: CpmTemplate[] = [
  {
    id: "deep-work",
    areaId: "craft",
    name: "Deep work",
    starter: "Open the project for 2 minutes",
    full: "Do a Focus Session on my project",
    measurement: {
      unit: "min",
      cadence: "daily",
      direction: "up",
      target: null,
    },
  },
  {
    id: "skill-practice",
    areaId: "craft",
    name: "Skill practice",
    starter: "Practise for 2 minutes",
    full: "Practise for 30 minutes",
    measurement: { unit: "min", cadence: "daily", direction: "up", target: 30 },
  },
  {
    id: "reach-out",
    areaId: "people",
    name: "Reach out",
    starter: "Think of someone to message",
    full: "Message or call someone",
  },
  {
    id: "no-spend",
    areaId: "money",
    name: "No-spend day",
    starter: "Skip one purchase",
    full: "Spend nothing today",
  },
  {
    id: "spending",
    areaId: "money",
    name: "Spending",
    starter: "Look at today's spending",
    full: "Write down today's spending",
    // Any number, in the owner's own currency (edit the unit); no target.
    measurement: {
      unit: "spent",
      cadence: "daily",
      direction: "maintain",
      target: null,
    },
  },
];

// ---- prompt-set templates (communication practice, gratitude, evening review) ---------------

export interface PromptHabitTemplate {
  id: string;
  name: string;
  starter: string;
  full: string;
  setId: string;
  cue: { kind: "none" } | { kind: "time"; time: string };
}

const comm = (id: string, name: string, starter: string, full: string): PromptHabitTemplate => ({
  id,
  name,
  starter,
  full,
  setId: "communication",
  cue: { kind: "none" },
});

export const COMMUNICATION_TEMPLATES: PromptHabitTemplate[] = [
  comm(
    "comm-start-conversation",
    "Start one conversation",
    "Say hello first",
    "Start one conversation",
  ),
  comm(
    "comm-speak-up",
    "Speak up once in a meeting",
    "Prepare one sentence",
    "Speak up once in a meeting",
  ),
  comm("comm-ask-question", "Ask one question", "Write the question down", "Ask one question"),
  comm("comm-thank-you", "Say a thank-you", "Think of who to thank", "Say a thank-you out loud"),
  comm(
    "comm-listen",
    "Listen without interrupting",
    "Listen for one minute",
    "Listen without interrupting",
  ),
];

export const REFLECTION_TEMPLATES: PromptHabitTemplate[] = [
  {
    id: "gratitude",
    name: "Gratitude",
    starter: "Name one good thing",
    full: "Write three good things",
    setId: "gratitude",
    cue: { kind: "none" },
  },
  {
    id: "evening-review",
    name: "Evening review",
    starter: "Name one thing that went well",
    full: "Answer the evening review",
    setId: "evening-review",
    cue: { kind: "time", time: "22:00" },
  },
];

// ---- the registry ---------------------------------------------------------------------------

export type TemplateAdder = "body" | "cpm" | "prompt";

/** One block of the New Habit picker: a list of templates and the notes that go with it. */
export interface TemplateCard {
  /** Cards with the same group share one picker card (Craft, People and Money show as one). */
  group: string;
  title: string;
  adder: TemplateAdder;
  testIdPrefix: string;
  items: { id: string; name: string }[];
  /** Muted line shown above the buttons. */
  note?: string;
  /** Extras this card carries: the weight unit chips, or the typed Reach out names. */
  extras?: ("weight-unit" | "reach-out")[];
}

export interface AreaRegistry {
  onboarding: HabitTemplate[];
  cards: TemplateCard[];
}

const cpmItems = (areaId: AreaId) => CPM_TEMPLATES.filter((t) => t.areaId === areaId);
const CPM_TITLE = "Craft, People and Money templates";
const cpmCard = (areaId: AreaId, extra: Partial<TemplateCard> = {}): TemplateCard => ({
  group: "cpm",
  title: CPM_TITLE,
  adder: "cpm",
  testIdPrefix: "cpm-template-",
  items: cpmItems(areaId),
  ...extra,
});

export const AREA_REGISTRY: Record<AreaId, AreaRegistry> = {
  body: {
    onboarding: ONBOARDING.body,
    cards: [
      {
        group: "body",
        title: "Body templates",
        adder: "body",
        testIdPrefix: "body-template-",
        items: BODY_TEMPLATES,
        note: NOT_A_MEDICAL_DEVICE,
        extras: ["weight-unit"],
      },
    ],
  },
  mind: {
    onboarding: ONBOARDING.mind,
    cards: [
      {
        group: "reflection",
        title: "Reflection",
        adder: "prompt",
        testIdPrefix: "prompt-template-",
        items: REFLECTION_TEMPLATES,
      },
    ],
  },
  craft: { onboarding: ONBOARDING.craft, cards: [cpmCard("craft")] },
  people: {
    onboarding: ONBOARDING.people,
    cards: [
      cpmCard("people", { extras: ["reach-out"] }),
      {
        group: "communication",
        title: "Communication practice",
        adder: "prompt",
        testIdPrefix: "prompt-template-",
        items: COMMUNICATION_TEMPLATES,
      },
    ],
  },
  money: {
    onboarding: ONBOARDING.money,
    cards: [cpmCard("money", { note: MONEY_COPY })],
  },
};

/** Onboarding templates per default Area. */
export const AREA_TEMPLATES: Record<AreaId, HabitTemplate[]> = {
  body: AREA_REGISTRY.body.onboarding,
  mind: AREA_REGISTRY.mind.onboarding,
  craft: AREA_REGISTRY.craft.onboarding,
  people: AREA_REGISTRY.people.onboarding,
  money: AREA_REGISTRY.money.onboarding,
};

/** Picker cards of one [group], across Areas, in Area order. */
export function cardsForGroup(group: string): TemplateCard[] {
  return Object.values(AREA_REGISTRY)
    .flatMap((a) => a.cards)
    .filter((c) => c.group === group);
}

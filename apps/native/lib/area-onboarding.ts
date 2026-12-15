/**
 * First-run onboarding from goals (SPEC-v4 section 5): the owner picks one to three Areas, takes
 * one editable template each, and starts with at most three Habits. Blocker setup comes after.
 */
import type { AreaId } from "./areas";
import { loadAreas } from "./area-store";
import type { SqlDb } from "./db/sql-writer";
import { createHabit, setIdentity } from "./habit-store";
import { validateHabit, type HabitInput } from "./habits";

/** Blocker key set once the Area picker has been finished (or skipped by an owner from before v4). */
export const AREAS_SETUP_KEY = "areas_setup";
export const MAX_ONBOARDING_AREAS = 3;
export const MAX_IDENTITY_LINE_LENGTH = 80;

export interface HabitTemplate {
  name: string;
  starter: string;
  full: string;
}

/** Editable starting points per default Area. Starters are the 2-minute form. */
export const AREA_TEMPLATES: Record<AreaId, HabitTemplate[]> = {
  body: [
    { name: "Move my body", starter: "Put on my shoes", full: "Walk or work out for 20 minutes" },
    { name: "Drink water", starter: "Drink one glass", full: "Drink eight glasses" },
    { name: "Wind down", starter: "Put my phone down", full: "Lights out at my bedtime" },
  ],
  mind: [
    { name: "Meditate", starter: "Sit and breathe for 1 minute", full: "Meditate for 10 minutes" },
    { name: "Write in my journal", starter: "Write one line", full: "Write the day's entry" },
    { name: "Read", starter: "Read one page", full: "Read for 20 minutes" },
  ],
  craft: [
    { name: "Write", starter: "Write one sentence", full: "Write my daily words" },
    {
      name: "Practise a skill",
      starter: "Practise for 2 minutes",
      full: "Practise for 30 minutes",
    },
    { name: "Deep work", starter: "Open the project", full: "One 25-minute Focus Session" },
  ],
  people: [
    {
      name: "Start a conversation",
      starter: "Say hello to one person",
      full: "Start one real conversation",
    },
    { name: "Reach out", starter: "Think of someone", full: "Message or call someone" },
  ],
  money: [
    {
      name: "Note my spending",
      starter: "Look at today's spending",
      full: "Write down today's spending",
    },
    { name: "No-spend day", starter: "Skip one purchase", full: "Spend nothing today" },
  ],
};

/** A template for an Area of the owner's own. */
export const CUSTOM_AREA_TEMPLATE: HabitTemplate = {
  name: "My new Habit",
  starter: "Do the first two minutes",
  full: "Do the full version",
};

export interface AreaPick {
  areaId: string;
  /** The template after the owner's edits. */
  template: HabitTemplate;
  /** Optional one-line "I am someone who ..." for this Area. */
  identityLine?: string;
}

export interface OnboardingInput {
  identity: string;
  picks: AreaPick[];
}

export type OnboardingResult = { ok: true; habitIds: string[] } | { ok: false; error: string };

export type OnboardingStep = "areas" | "blocker";

/** Areas always come first; Blocker setup is offered only after them. */
export function nextOnboardingStep(s: {
  areasDone: boolean;
  blockerDone: boolean;
}): OnboardingStep | null {
  if (!s.areasDone) return "areas";
  return s.blockerDone ? null : "blocker";
}

function asInput(p: AreaPick): HabitInput {
  return {
    name: p.template.name,
    starter: p.template.starter,
    full: p.template.full,
    activeDays: "1234567",
    cue: { kind: "none" },
    areaId: p.areaId,
  };
}

/** Saves the Identity, the Area lines and one Habit per pick. Validates everything before writing. */
export async function completeAreaOnboarding(
  db: SqlDb,
  input: OnboardingInput,
  now: number,
  newId?: () => string,
): Promise<OnboardingResult> {
  const { picks } = input;
  if (picks.length < 1) return { ok: false, error: "Pick at least one Area." };
  if (picks.length > MAX_ONBOARDING_AREAS)
    return { ok: false, error: `Pick up to ${MAX_ONBOARDING_AREAS} Areas to start.` };
  if (new Set(picks.map((p) => p.areaId)).size !== picks.length)
    return { ok: false, error: "Take one template per Area." };
  if (!input.identity.trim()) return { ok: false, error: "Write your Identity first." };

  const areas = await loadAreas(db);
  for (const p of picks) {
    if (!areas.some((a) => a.id === p.areaId)) return { ok: false, error: "That Area is gone." };
    if ((p.identityLine?.trim().length ?? 0) > MAX_IDENTITY_LINE_LENGTH)
      return { ok: false, error: "Keep each Area line to one short sentence." };
    const error = validateHabit(asInput(p), [], null);
    if (error) return { ok: false, error };
  }

  await setIdentity(db, input.identity, now);
  const habitIds: string[] = [];
  for (const p of picks) {
    const line = p.identityLine?.trim() || null;
    await db.run(
      "UPDATE area SET identity_line = ?, updated_at = ? WHERE id = ?",
      line,
      now,
      p.areaId,
    );
    const r = await createHabit(db, asInput(p), now, newId);
    if (!r.ok) return r;
    habitIds.push(r.id);
  }
  return { ok: true, habitIds };
}

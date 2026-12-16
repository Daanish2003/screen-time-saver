/**
 * First-run onboarding from goals (SPEC-v4 section 5): the owner picks one to three Areas, takes
 * one editable template each, and starts with at most three Habits. Blocker setup comes after.
 */
import { loadAreas } from "./area-store";
import type { SqlDb } from "./db/sql-writer";
import { createHabit, setIdentity } from "./habit-store";
import { validateHabit, type HabitInput } from "./habits";
import { NOT_A_MEDICAL_DEVICE } from "./weight";
import { AREA_TEMPLATES, CUSTOM_AREA_TEMPLATE, type HabitTemplate } from "./template-registry";

export { AREA_TEMPLATES, CUSTOM_AREA_TEMPLATE, type HabitTemplate };

/** Blocker key set once the Area picker has been finished (or skipped by an owner from before v4). */
export const AREAS_SETUP_KEY = "areas_setup";
export const MAX_ONBOARDING_AREAS = 3;
/** The Identity a first-run owner starts with until they write their own. */
export const DEFAULT_IDENTITY = "I am someone who keeps showing up";

/** A line to show under a picked Area: Body carries the not-a-medical-device note (SPEC-v4). */
export function pickNote(areaId: string): string | null {
  return areaId === "body" ? NOT_A_MEDICAL_DEVICE : null;
}
export const MAX_IDENTITY_LINE_LENGTH = 80;

export interface AreaPick {
  areaId: string;
  /** The template after the owner's edits. */
  template: HabitTemplate;
  /** Optional one-line "I am someone who ..." for this Area. */
  identityLine?: string;
}

export interface OnboardingInput {
  /** Blank means the default Identity. */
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
    return {
      ok: false,
      error: `Pick up to ${MAX_ONBOARDING_AREAS} Areas to start.`,
    };
  if (new Set(picks.map((p) => p.areaId)).size !== picks.length)
    return { ok: false, error: "Take one template per Area." };

  const areas = await loadAreas(db);
  for (const p of picks) {
    if (!areas.some((a) => a.id === p.areaId)) return { ok: false, error: "That Area is gone." };
    if ((p.identityLine?.trim().length ?? 0) > MAX_IDENTITY_LINE_LENGTH)
      return { ok: false, error: "Keep each Area line to one short sentence." };
    const error = validateHabit(asInput(p), [], null);
    if (error) return { ok: false, error };
  }

  // First run does not ask for an Identity, but every Habit needs one: seed the neutral default.
  // Today offers to make it the owner's own after the first log.
  await setIdentity(db, input.identity.trim() || DEFAULT_IDENTITY, now);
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

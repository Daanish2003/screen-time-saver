/**
 * Body Area Habit templates (SPEC-v4 section 9): a weekly Weigh in and Waist, plus eating Habits.
 * Eating is Habits only: no calorie targets, no food database. Each is editable once created.
 */
import type { MeasurementInput } from "./measurement-store";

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

const EVERY_DAY = "1234567";

export const BODY_TEMPLATES: BodyTemplate[] = [
  {
    id: "weigh-in",
    kind: "weigh-in",
    name: "Weigh in",
    starter: "Step on the scale once",
    full: "Weigh in and log the number",
    activeDays: EVERY_DAY,
    measurement: { unit: "kg", cadence: "weekly", direction: "maintain", target: null },
  },
  {
    id: "waist",
    kind: "waist",
    name: "Waist",
    starter: "Measure once",
    full: "Measure and log the number",
    activeDays: EVERY_DAY,
    measurement: { unit: "cm", cadence: "weekly", direction: "maintain", target: null },
  },
  // Manual numbers: no sensors, no new permission (SPEC-v4 section 9).
  {
    id: "water",
    kind: "number",
    name: "Water",
    starter: "Drink one glass",
    full: "Reach my glasses for the day",
    activeDays: EVERY_DAY,
    measurement: { unit: "glasses", cadence: "daily", direction: "up", target: null },
  },
  {
    id: "steps",
    kind: "number",
    name: "Steps",
    starter: "Enter today's steps",
    full: "Reach my step goal",
    activeDays: EVERY_DAY,
    measurement: { unit: "steps", cadence: "daily", direction: "up", target: null },
  },
  {
    id: "workout",
    kind: "workout",
    name: "Workout",
    starter: "Move for 5 minutes",
    full: "Log my workout minutes and type",
    activeDays: EVERY_DAY,
    measurement: { unit: "min", cadence: "daily", direction: "up", target: null },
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

/** Daily plan (SPEC-v4 section 7): up to three picks that set the Next up order. Optional, off by default. */

export const MAX_PLAN = 3;

export interface PlanPick {
  kind: "habit" | "milestone";
  id: string;
}

export interface PlanGoal {
  milestoneIds: string[];
  habitIds: string[];
}

/** Adds the pick, or removes it when already picked. A fourth pick is ignored. */
export function togglePick(plan: PlanPick[], pick: PlanPick): PlanPick[] {
  const same = (p: PlanPick) => p.kind === pick.kind && p.id === pick.id;
  if (plan.some(same)) return plan.filter((p) => !same(p));
  return plan.length >= MAX_PLAN ? plan : [...plan, pick];
}

/** Habit ids the plan puts first: picked Habits, and the linked Habits of a picked milestone's Goal. */
export function planHabitIds(plan: PlanPick[], goals: PlanGoal[]): string[] {
  const out: string[] = [];
  for (const p of plan) {
    const ids =
      p.kind === "habit"
        ? [p.id]
        : (goals.find((g) => g.milestoneIds.includes(p.id))?.habitIds ?? []);
    for (const id of ids) if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** Planned items first in pick order; everything else keeps its order. */
export function prioritise<T extends { id: string }>(
  due: T[],
  plan: PlanPick[],
  goals: PlanGoal[],
): T[] {
  const first = planHabitIds(plan, goals)
    .map((id) => due.find((d) => d.id === id))
    .filter((d): d is T => !!d);
  return [...first, ...due.filter((d) => !first.includes(d))];
}

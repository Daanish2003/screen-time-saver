/**
 * Areas (SPEC-v4 section 5): labels that group Habits. Defaults Body, Mind, Craft, People, Money;
 * the owner can hide any and add up to two of their own. Pure; the database side is ./area-store.
 */

/** The five default Areas. Custom Areas have their own generated ids. */
export type AreaId = "body" | "mind" | "craft" | "people" | "money";

/** The default Areas, in order. */
export const AREA_IDS: readonly AreaId[] = ["body", "mind", "craft", "people", "money"];

export function isAreaId(id: string): id is AreaId {
  return (AREA_IDS as readonly string[]).includes(id);
}

/** The entry of an Area-keyed map for [areaId], or undefined for an Area of the owner's own. */
export function forArea<T>(map: Record<AreaId, T>, areaId: string): T | undefined {
  return isAreaId(areaId) ? map[areaId] : undefined;
}

export const MAX_CUSTOM_AREAS = 2;
export const MAX_AREA_NAME_LENGTH = 24;
/** Habits made before v4 (and Habits created without a choice) live here. */
export const DEFAULT_AREA_ID: AreaId = "mind";

export interface Area {
  id: string;
  name: string;
  /** One of the five defaults (cannot be deleted, only hidden). */
  builtin: boolean;
  hidden: boolean;
  position: number;
  /** Optional "I am someone who" line for this Area. */
  identityLine?: string | null;
}

export interface AreaGroup<T> {
  area: Area;
  items: T[];
  done: number;
  total: number;
  /** Every item is done: Today shows the heading and count only. */
  collapsed: boolean;
}

/** Visible Areas in order with their items; Areas with no items (or hidden) are left out. */
export function groupByArea<T extends { areaId: string; done: boolean }>(
  areas: Area[],
  items: T[],
): AreaGroup<T>[] {
  return [...areas]
    .filter((a) => !a.hidden)
    .sort((a, b) => a.position - b.position)
    .map((area) => {
      const mine = items.filter((i) => i.areaId === area.id);
      const done = mine.filter((i) => i.done).length;
      return {
        area,
        items: mine,
        done,
        total: mine.length,
        collapsed: mine.length > 0 && done === mine.length,
      };
    })
    .filter((g) => g.total > 0);
}

export function validateAreaName(name: string, areas: Area[]): string | null {
  const n = name.trim();
  if (!n) return "Give the Area a name.";
  if (n.length > MAX_AREA_NAME_LENGTH)
    return `Keep the name under ${MAX_AREA_NAME_LENGTH} letters.`;
  if (areas.some((a) => a.name.toLowerCase() === n.toLowerCase()))
    return "That Area already exists.";
  return null;
}

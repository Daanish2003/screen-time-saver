import { levelForXp } from "./progress";

export type Rank = "E" | "D" | "C" | "B" | "A" | "S";

/** Rank letter by Level band: E 1-3, D 4-9, C 10-19, B 20-34, A 35-49, S 50 and up. */
export function rankForLevel(level: number): Rank {
  if (level >= 50) return "S";
  if (level >= 35) return "A";
  if (level >= 20) return "B";
  if (level >= 10) return "C";
  if (level >= 4) return "D";
  return "E";
}

/** Rank for total XP. XP only grows, so Rank never goes down. */
export const rankForXp = (xp: number): Rank => rankForLevel(levelForXp(xp).level);

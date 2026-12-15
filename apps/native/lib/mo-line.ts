/**
 * Mo's line on Today (SPEC-v4 section 11): one short, dismissible line, only on an event
 * (finishing Next up, recovering after a miss, finishing a Goal), at most once a day.
 * Copy varies by Area, is fixed text (no AI), and never shames.
 */
import type { AreaId } from "./areas";
import type { SqlDb } from "./db/sql-writer";

export type MoEvent = "next-up" | "recovered" | "goal";

type AreaKey = AreaId | "general";

export const MO_COPY: Record<MoEvent, Record<AreaKey, string>> = {
  "next-up": {
    body: "Nice. Your body noticed that one.",
    mind: "Done. A calm, clear step.",
    craft: "Another piece of the work is in place.",
    people: "That was a kind thing to do for a connection.",
    money: "Done. Small steady steps add up.",
    general: "Nice. That one is done.",
  },
  recovered: {
    body: "Welcome back. Your body is glad you're here.",
    mind: "Welcome back. One day off changes nothing.",
    craft: "Back at it. The work waited for you.",
    people: "Good to see you again. Reaching back in counts.",
    money: "Back on track. One step is all it takes.",
    general: "Welcome back. Starting again is the habit.",
  },
  goal: {
    body: "A Goal for your body is done. Enjoy it.",
    mind: "A Goal for your mind is done. Well earned.",
    craft: "A Goal in your craft is done. Look at what you made.",
    people: "A Goal with people is done. That took heart.",
    money: "A Goal with money is done. Take a moment.",
    general: "A Goal is done. Take a moment to enjoy it.",
  },
};

const PRIORITY: MoEvent[] = ["goal", "recovered", "next-up"];

/** The one event Mo speaks about when several happened together. */
export function pickMoEvent(events: MoEvent[]): MoEvent | null {
  return PRIORITY.find((e) => events.includes(e)) ?? null;
}

export function moLineFor(event: MoEvent, areaId: string): string {
  const copy = MO_COPY[event];
  return areaId in copy && areaId !== "general" ? copy[areaId as AreaKey] : copy.general;
}

const KEY = "mo_line_day";

/**
 * True the first time it is called on a given local day (and records that), false after.
 * Keeps Mo to one line a day; dismissing it does not free up another.
 */
export async function claimMoLine(db: SqlDb, today: string): Promise<boolean> {
  const rows = (await db.all("SELECT value FROM setting WHERE key = ?", KEY)) as {
    value: string;
  }[];
  if (rows[0]?.value === today) return false;
  await db.run("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", KEY, today);
  return true;
}

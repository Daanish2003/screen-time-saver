/**
 * Journal entry rules (SPEC-v4 section 7). One private entry per day: three optional prompts and
 * free text; any one of them is enough. Pure; persistence is in ./journal-store.
 */

/** Id of the built-in "Write today's entry" Habit. */
export const JOURNAL_HABIT_ID = "journal";

export const JOURNAL_PROMPTS = [
  { key: "wentWell", label: "What went well?" },
  { key: "wasHard", label: "What was hard?" },
  { key: "willChange", label: "What will I change?" },
] as const;

export interface JournalInput {
  wentWell?: string;
  wasHard?: string;
  willChange?: string;
  text?: string;
  /** Set by a prompt set (communication, gratitude, evening review); plain entries have none. */
  tag?: string | null;
}

export interface JournalEntry {
  day: string;
  wentWell: string;
  wasHard: string;
  willChange: string;
  text: string;
  tag: string | null;
  createdAt: number;
  updatedAt: number;
}

export type NormalizedEntry = Pick<JournalEntry, "wentWell" | "wasHard" | "willChange" | "text">;

export function normalizeEntry(input: JournalInput): NormalizedEntry {
  return {
    wentWell: (input.wentWell ?? "").trim(),
    wasHard: (input.wasHard ?? "").trim(),
    willChange: (input.willChange ?? "").trim(),
    text: (input.text ?? "").trim(),
  };
}

export const isBlankEntry = (e: NormalizedEntry): boolean =>
  !e.wentWell && !e.wasHard && !e.willChange && !e.text;

/** Null when the entry can be saved. */
export function validateEntry(input: JournalInput): string | null {
  return isBlankEntry(normalizeEntry(input)) ? "Write an answer or a few words to save." : null;
}

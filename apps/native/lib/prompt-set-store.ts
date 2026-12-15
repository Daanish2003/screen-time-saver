/**
 * Prompt sets (SPEC-v4 section 7, ticket #129): a Habit can carry a short set of prompts. Answering
 * one saves a Journal reflection tagged with the Area (private, like the Journal, and left out of
 * exports unless the Journal is switched on). Communication practice, gratitude and the evening
 * review are all prompt sets, not separate mechanisms.
 */
import type { SqlDb } from "./db/sql-writer";
import { createHabit, logHabit, type SaveResult } from "./habit-store";
import { addDays } from "./progress";
import { dayOf } from "./usage";
import { newId } from "./uuid";

export interface PromptSet {
  id: string;
  title: string;
  areaId: string;
  prompts: { label: string }[];
  /** Answering the set logs its Habit (Starter) when the Habit is not done yet today. */
  logsHabit: boolean;
  /** Index of the "what I'll change" prompt, when the set has one (shown in the Weekly review). */
  changeIndex: number | null;
}

export const PROMPT_SETS: Record<string, PromptSet> = {
  communication: {
    id: "communication",
    title: "30-second reflection",
    areaId: "people",
    prompts: [{ label: "What I tried" }, { label: "How it went" }, { label: "What I'll change" }],
    logsHabit: false,
    changeIndex: 2,
  },
  gratitude: {
    id: "gratitude",
    title: "Three good things",
    areaId: "mind",
    prompts: [{ label: "Good thing 1" }, { label: "Good thing 2" }, { label: "Good thing 3" }],
    logsHabit: true,
    changeIndex: null,
  },
  "evening-review": {
    id: "evening-review",
    title: "Evening review",
    areaId: "mind",
    prompts: [
      { label: "What went well today?" },
      { label: "What was hard?" },
      { label: "What I'll change" },
    ],
    logsHabit: true,
    changeIndex: 2,
  },
};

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

const ALL_TEMPLATES = [...COMMUNICATION_TEMPLATES, ...REFLECTION_TEMPLATES];

/** Creates a Habit from a prompt-set template and attaches its prompt set. */
export async function addPromptHabit(
  db: SqlDb,
  templateId: string,
  now: number,
): Promise<SaveResult> {
  const t = ALL_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return { ok: false, error: "Unknown template." };
  const r = await createHabit(
    db,
    {
      name: t.name,
      starter: t.starter,
      full: t.full,
      activeDays: "1234567",
      cue: t.cue,
      areaId: PROMPT_SETS[t.setId].areaId,
    },
    now,
  );
  if (r.ok) {
    await db.run("INSERT INTO habit_prompt_set (habit_id, set_id) VALUES (?, ?)", r.id, t.setId);
  }
  return r;
}

/** Habit id to prompt set id, for the Habits that carry one. */
export async function loadPromptSetMap(db: SqlDb): Promise<Record<string, string>> {
  const rows = (await db.all("SELECT habit_id, set_id FROM habit_prompt_set")) as {
    habit_id: string;
    set_id: string;
  }[];
  return Object.fromEntries(rows.map((r) => [r.habit_id, r.set_id]));
}

export type ReflectionResult = { ok: true } | { ok: false; error: string };

/** Saves one answered prompt set. Blank answers are not saved: the reflection is skippable. */
export async function saveReflection(
  db: SqlDb,
  input: { habitId: string; answers: string[] },
  now: number,
): Promise<ReflectionResult> {
  const setId = (await loadPromptSetMap(db))[input.habitId];
  const set = setId ? PROMPT_SETS[setId] : undefined;
  if (!set) return { ok: false, error: "This Habit has no prompts." };
  const [a1, a2, a3] = [0, 1, 2].map((i) => (input.answers[i] ?? "").trim());
  if (!a1 && !a2 && !a3) return { ok: false, error: "Write an answer to save." };
  const day = dayOf(now);
  await db.run(
    `INSERT INTO journal_reflection (id, day, set_id, area_id, habit_id, a1, a2, a3, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newId(),
    day,
    set.id,
    set.areaId,
    input.habitId,
    a1,
    a2,
    a3,
    now,
  );
  if (set.logsHabit) {
    const done = (await db.all(
      "SELECT 1 AS x FROM habit_log WHERE habit_id = ? AND day = ?",
      input.habitId,
      day,
    )) as unknown[];
    if (done.length === 0) await logHabit(db, input.habitId, "starter", now);
  }
  return { ok: true };
}

export interface Reflection {
  id: string;
  day: string;
  title: string;
  areaId: string;
  /** The non-empty answers, in order. */
  answers: string[];
}

/** Journal reflections, newest first. Shown on the Journal screen; exempt from XP. */
export async function loadReflections(db: SqlDb): Promise<Reflection[]> {
  const rows = (await db.all(
    "SELECT id, day, set_id, area_id, a1, a2, a3 FROM journal_reflection ORDER BY day DESC, created_at DESC",
  )) as {
    id: string;
    day: string;
    set_id: string;
    area_id: string;
    a1: string;
    a2: string;
    a3: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    title: PROMPT_SETS[r.set_id]?.title ?? "Reflection",
    areaId: r.area_id,
    answers: [r.a1, r.a2, r.a3].filter(Boolean),
  }));
}

export interface WeekJournalSummary {
  /** Journal entries and reflections written this week. */
  count: number;
  /** The owner's "what I'll change" lines, and nothing else from the journal. */
  changeLines: string[];
}

/** The Weekly review's journal lines for the Monday-to-Sunday week at [weekStart]. */
export async function weekJournalSummary(
  db: SqlDb,
  weekStart: string,
): Promise<WeekJournalSummary> {
  const end = addDays(weekStart, 6);
  const entries = (await db.all(
    "SELECT will_change FROM journal_entry WHERE day >= ? AND day <= ?",
    weekStart,
    end,
  )) as { will_change: string }[];
  const refl = (await db.all(
    "SELECT set_id, a3 FROM journal_reflection WHERE day >= ? AND day <= ?",
    weekStart,
    end,
  )) as { set_id: string; a3: string }[];
  const changeLines = [
    ...entries.map((e) => e.will_change),
    ...refl.filter((r) => PROMPT_SETS[r.set_id]?.changeIndex === 2).map((r) => r.a3),
  ].filter((l) => l.trim() !== "");
  return { count: entries.length + refl.length, changeLines };
}

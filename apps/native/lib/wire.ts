/**
 * The one definition of every message that crosses the native <-> JS bridge, as versioned JSON lines
 * (`{"v":1,...}`, keys in a fixed order, one message per line). The Kotlin twin is `Wire` in the
 * rules-engine; both sides parse the same golden strings in packages/wire-fixtures/wire.tsv.
 *
 * Writers emit only the current version. Parsers also accept the older space-delimited lines, so lines
 * queued before an upgrade are not lost. A line that is neither (or has a newer version) parses to null.
 */
export const WIRE_VERSION = 1;

export interface Codec<T> {
  /** Reads the current JSON or the old text line; null when it is neither. */
  parse(line: string): T | null;
  /** Writes the current JSON only. */
  encode(value: T): string;
}

export type BlockOutcome = "WENT_BACK" | "CONTINUED";
export type SessionMode = "FOCUS" | "BEAST";
export type SessionOutcome = "COMPLETED" | "ENDED_EARLY" | "EMERGENCY_EXIT";
export type NudgeTrigger = "CONTINUOUS" | "OPENS";
export type NudgeOutcome = "ACCEPTED" | "DISMISSED" | "LEFT" | "IGNORED";

export interface BlockEventRow {
  atMillis: number;
  pkg: string;
  outcome: BlockOutcome;
  reason: string | null;
  /** Optional "what will you do in this app?" note; local-only, never sent anywhere. */
  note?: string | null;
}

/** A Stay: one continuous span in the foreground in one app, recorded by the service. */
export interface Stay {
  pkg: string;
  startMillis: number;
  endMillis: number;
}

export interface Session {
  mode: SessionMode;
  startMillis: number;
  plannedMillis: number;
}

export interface SessionRecordRow extends Session {
  actualMillis: number;
  outcome: SessionOutcome;
}

export interface NudgeRow {
  /** When the Nudge was shown. */
  atMillis: number;
  pkg: string;
  trigger: NudgeTrigger;
  outcome: NudgeOutcome;
  /** Whether the response earned the XP bonus. */
  bonus: boolean;
}

export interface PauseState {
  startMillis: number;
  untilMillis: number | null;
}

/** The open Payment mode window: when it began and when it ends itself. */
export interface PaymentState {
  startMillis: number;
  untilMillis: number;
}

export interface PausePeriodRow {
  startMillis: number;
  endMillis: number;
}

/** A Schedule as the service enforces it (Group members already resolved to [pkgs]). */
export interface WireSchedule {
  id: string;
  enabled: boolean;
  mode: SessionMode;
  /** ISO weekdays 1..7. */
  days: number[];
  startMin: number;
  endMin: number;
  pkgs: string[];
}

/** A Limit as the service enforces it (Group members already resolved to [pkgs]). */
export interface WireLimit {
  kind: "MINUTES" | "OPENS";
  value: number;
  /** Minutes per open; OPENS Limits only. */
  perOpen: number | null;
  pkgs: string[];
}

/** A Habit gate as the service enforces it: Block packages locked until the Habit is done today. */
export interface WireHabitGate {
  habitId: string;
  /** Next local midnight when the Habit is done today; null while it is not. */
  clearedUntilMillis: number | null;
  pkgs: string[];
}

/** What the home screen widget shows: Streak, Level and today's total foreground time. */
export interface WidgetSummary {
  streak: number;
  level: number;
  /** Foreground millis today, all apps. */
  todayMs: number;
  /** When the summary was computed. */
  atMillis: number;
}

type Json = Record<string, unknown>;

const isInt = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x);
const isStr = (x: unknown): x is string => typeof x === "string";
const oneOf = <T extends string>(set: readonly T[], x: unknown): x is T =>
  isStr(x) && (set as readonly string[]).includes(x);
const strList = (x: unknown): string[] | null =>
  Array.isArray(x) && x.every(isStr) ? (x as string[]) : null;
const intList = (x: unknown): number[] | null =>
  Array.isArray(x) && x.every(isInt) ? (x as number[]) : null;

/** `{"v":1,<fields>}` in the order given; null and undefined fields are left out. */
function line(fields: Json): string {
  const out: Json = { v: WIRE_VERSION };
  for (const [k, v] of Object.entries(fields)) if (v !== null && v !== undefined) out[k] = v;
  return JSON.stringify(out);
}

/** Builds a codec from a JSON reader and an old-format reader. */
function codec<T>(
  encode: (v: T) => string,
  fromJson: (o: Json) => T | null,
  fromLegacy: (line: string) => T | null,
): Codec<T> {
  return {
    encode,
    parse(raw) {
      const s = raw.trim();
      if (!s.startsWith("{")) return fromLegacy(s);
      let o: unknown;
      try {
        o = JSON.parse(s);
      } catch {
        return null;
      }
      if (typeof o !== "object" || o === null || Array.isArray(o)) return null;
      if ((o as Json).v !== WIRE_VERSION) return null;
      return fromJson(o as Json);
    },
  };
}

const OUTCOMES: readonly BlockOutcome[] = ["WENT_BACK", "CONTINUED"];
const MODES: readonly SessionMode[] = ["FOCUS", "BEAST"];
const SESSION_OUTCOMES: readonly SessionOutcome[] = ["COMPLETED", "ENDED_EARLY", "EMERGENCY_EXIT"];
const TRIGGERS: readonly NudgeTrigger[] = ["CONTINUOUS", "OPENS"];
const NUDGE_OUTCOMES: readonly NudgeOutcome[] = ["ACCEPTED", "DISMISSED", "LEFT", "IGNORED"];
const LIMIT_KINDS = ["MINUTES", "OPENS"] as const;

const sorted = <T>(xs: T[]) => [...xs].sort();
const sortedNums = (xs: number[]) => [...xs].sort((a, b) => a - b);

/** A Block outcome. */
export const event: Codec<BlockEventRow> = codec(
  (e) => line({ at: e.atMillis, pkg: e.pkg, outcome: e.outcome, reason: e.reason, note: e.note }),
  (o) =>
    isInt(o.at) && isStr(o.pkg) && oneOf(OUTCOMES, o.outcome)
      ? {
          atMillis: o.at,
          pkg: o.pkg,
          outcome: o.outcome,
          reason: isStr(o.reason) ? o.reason : null,
          ...(isStr(o.note) ? { note: o.note } : {}),
        }
      : null,
  (s) => {
    const parts = s.split(" ");
    if (parts.length < 3) return null;
    const atMillis = Number(parts[0]);
    if (!Number.isInteger(atMillis) || !oneOf(OUTCOMES, parts[2])) return null;
    const reason = parts.slice(3).join(" ");
    return { atMillis, pkg: parts[1], outcome: parts[2], reason: reason === "" ? null : reason };
  },
);

export const stay: Codec<Stay> = codec(
  (s) => line({ start: s.startMillis, end: s.endMillis, pkg: s.pkg }),
  (o) =>
    isInt(o.start) && isInt(o.end) && isStr(o.pkg) && o.end > o.start
      ? { pkg: o.pkg, startMillis: o.start, endMillis: o.end }
      : null,
  (s) => {
    const p = s.split(" ");
    if (p.length !== 3) return null;
    const [startMillis, endMillis] = [Number(p[0]), Number(p[1])];
    if (
      !Number.isInteger(startMillis) ||
      !Number.isInteger(endMillis) ||
      endMillis <= startMillis
    ) {
      return null;
    }
    return { pkg: p[2], startMillis, endMillis };
  },
);

/** The running session. */
export const session: Codec<Session> = codec(
  (s) => line({ mode: s.mode, start: s.startMillis, planned: s.plannedMillis }),
  (o) =>
    oneOf(MODES, o.mode) && isInt(o.start) && isInt(o.planned)
      ? { mode: o.mode, startMillis: o.start, plannedMillis: o.planned }
      : null,
  (s) => {
    const p = s.split(" ");
    if (p.length !== 3 || !oneOf(MODES, p[0])) return null;
    const [startMillis, plannedMillis] = [Number(p[1]), Number(p[2])];
    if (!Number.isInteger(startMillis) || !Number.isInteger(plannedMillis)) return null;
    return { mode: p[0], startMillis, plannedMillis };
  },
);

/** A finished session. */
export const sessionRecord: Codec<SessionRecordRow> = codec(
  (r) =>
    line({
      mode: r.mode,
      start: r.startMillis,
      planned: r.plannedMillis,
      actual: r.actualMillis,
      outcome: r.outcome,
    }),
  (o) =>
    oneOf(MODES, o.mode) &&
    isInt(o.start) &&
    isInt(o.planned) &&
    isInt(o.actual) &&
    oneOf(SESSION_OUTCOMES, o.outcome)
      ? {
          mode: o.mode,
          startMillis: o.start,
          plannedMillis: o.planned,
          actualMillis: o.actual,
          outcome: o.outcome,
        }
      : null,
  (s) => {
    const p = s.split(" ");
    if (p.length !== 5 || !oneOf(MODES, p[0]) || !oneOf(SESSION_OUTCOMES, p[4])) return null;
    const [startMillis, plannedMillis, actualMillis] = [Number(p[1]), Number(p[2]), Number(p[3])];
    if (![startMillis, plannedMillis, actualMillis].every(Number.isInteger)) return null;
    return { mode: p[0], startMillis, plannedMillis, actualMillis, outcome: p[4] };
  },
);

/** An ended Nudge. */
export const nudge: Codec<NudgeRow> = codec(
  (n) =>
    line({ at: n.atMillis, pkg: n.pkg, trigger: n.trigger, outcome: n.outcome, bonus: n.bonus }),
  (o) =>
    isInt(o.at) &&
    isStr(o.pkg) &&
    oneOf(TRIGGERS, o.trigger) &&
    oneOf(NUDGE_OUTCOMES, o.outcome) &&
    typeof o.bonus === "boolean"
      ? { atMillis: o.at, pkg: o.pkg, trigger: o.trigger, outcome: o.outcome, bonus: o.bonus }
      : null,
  (s) => {
    const p = s.split(" ");
    if (p.length !== 5) return null;
    const atMillis = Number(p[0]);
    if (!Number.isInteger(atMillis) || !oneOf(TRIGGERS, p[2]) || !oneOf(NUDGE_OUTCOMES, p[3])) {
      return null;
    }
    if (p[4] !== "0" && p[4] !== "1") return null;
    return { atMillis, pkg: p[1], trigger: p[2], outcome: p[3], bonus: p[4] === "1" };
  },
);

/** The open Pause. */
export const pause: Codec<PauseState> = codec(
  (p) => line({ start: p.startMillis, until: p.untilMillis }),
  (o) =>
    isInt(o.start) && (o.until === undefined || o.until === null || isInt(o.until))
      ? { startMillis: o.start, untilMillis: isInt(o.until) ? o.until : null }
      : null,
  (s) => {
    const p = s.split(" ");
    const startMillis = Number(p[0]);
    if (p[0] === "" || !Number.isInteger(startMillis) || p.length > 2) return null;
    if (p[1] === undefined) return { startMillis, untilMillis: null };
    const untilMillis = Number(p[1]);
    return Number.isInteger(untilMillis) ? { startMillis, untilMillis } : null;
  },
);

/** A finished Pause period. */
export const pauseRecord: Codec<PausePeriodRow> = codec(
  (p) => line({ start: p.startMillis, end: p.endMillis }),
  (o) => (isInt(o.start) && isInt(o.end) ? { startMillis: o.start, endMillis: o.end } : null),
  (s) => {
    const p = s.split(" ");
    if (p.length !== 2) return null;
    const [startMillis, endMillis] = [Number(p[0]), Number(p[1])];
    return Number.isInteger(startMillis) && Number.isInteger(endMillis)
      ? { startMillis, endMillis }
      : null;
  },
);

/** The open Payment mode window (60 s, ends itself). */
export const payment: Codec<PaymentState> = codec(
  (p) => line({ start: p.startMillis, until: p.untilMillis }),
  (o) => (isInt(o.start) && isInt(o.until) ? { startMillis: o.start, untilMillis: o.until } : null),
  (s) => {
    const p = s.split(" ");
    if (p.length !== 2) return null;
    const [startMillis, untilMillis] = [Number(p[0]), Number(p[1])];
    return Number.isInteger(startMillis) && Number.isInteger(untilMillis)
      ? { startMillis, untilMillis }
      : null;
  },
);

function buildSchedule(
  id: string,
  enabled: boolean,
  mode: unknown,
  days: number[],
  startMin: number,
  endMin: number,
  pkgs: string[],
): WireSchedule | null {
  const validDays = sortedNums([...new Set(days.filter((d) => d >= 1 && d <= 7))]);
  const inDay = (m: number) => Number.isInteger(m) && m >= 0 && m <= 1439;
  if (!oneOf(MODES, mode) || validDays.length === 0 || pkgs.length === 0) return null;
  if (!inDay(startMin) || !inDay(endMin) || startMin === endMin) return null;
  return { id, enabled, mode, days: validDays, startMin, endMin, pkgs: sorted([...new Set(pkgs)]) };
}

/** A Schedule mirrored to the service. */
export const schedule: Codec<WireSchedule> = codec(
  (s) =>
    line({
      id: s.id,
      enabled: s.enabled,
      mode: s.mode,
      days: sortedNums(s.days),
      start: s.startMin,
      end: s.endMin,
      pkgs: sorted(s.pkgs),
    }),
  (o) => {
    const days = intList(o.days);
    const pkgs = strList(o.pkgs);
    if (!isStr(o.id) || typeof o.enabled !== "boolean" || !days || !pkgs) return null;
    if (!isInt(o.start) || !isInt(o.end)) return null;
    return buildSchedule(o.id, o.enabled, o.mode, days, o.start, o.end, pkgs);
  },
  (s) => {
    const p = s.split(" ");
    if (p.length !== 7) return null;
    const days = p[3].split("").map(Number).filter(Number.isInteger);
    return buildSchedule(
      p[0],
      p[1] === "1",
      p[2],
      days,
      Number(p[4]),
      Number(p[5]),
      p[6].split(",").filter((x) => x.trim() !== ""),
    );
  },
);

function buildLimit(kind: unknown, value: number, perOpen: number | null, pkgs: string[]) {
  if (!oneOf(LIMIT_KINDS, kind) || value <= 0 || pkgs.length === 0) return null;
  const per = kind === "OPENS" && perOpen !== null && perOpen > 0 ? perOpen : null;
  const limit: WireLimit = { kind, value, perOpen: per, pkgs: sorted([...new Set(pkgs)]) };
  return limit;
}

/** A Limit mirrored to the service. */
export const limit: Codec<WireLimit> = codec(
  (l) => line({ kind: l.kind, value: l.value, perOpen: l.perOpen, pkgs: sorted(l.pkgs) }),
  (o) => {
    const pkgs = strList(o.pkgs);
    if (!isInt(o.value) || !pkgs) return null;
    if (o.perOpen !== undefined && o.perOpen !== null && !isInt(o.perOpen)) return null;
    return buildLimit(o.kind, o.value, isInt(o.perOpen) ? o.perOpen : null, pkgs);
  },
  (s) => {
    const p = s.split(" ");
    if (p.length !== 4) return null;
    const perOpen = Number(p[2]);
    return buildLimit(
      p[0],
      Number(p[1]),
      Number.isInteger(perOpen) ? perOpen : null,
      p[3].split(",").filter((x) => x.trim() !== ""),
    );
  },
);

/** The widget summary mirrored to the home screen widget. No old text format exists. */
export const widget: Codec<WidgetSummary> = codec<WidgetSummary>(
  (w) => line({ streak: w.streak, level: w.level, today: w.todayMs, at: w.atMillis }),
  (o) =>
    isInt(o.streak) &&
    o.streak >= 0 &&
    isInt(o.level) &&
    o.level >= 1 &&
    isInt(o.today) &&
    o.today >= 0 &&
    isInt(o.at)
      ? { streak: o.streak, level: o.level, todayMs: o.today, atMillis: o.at }
      : null,
  () => null,
);

/** A Habit gate mirrored to the service. No old text format exists. */
export const habitGate: Codec<WireHabitGate> = codec<WireHabitGate>(
  (g) => line({ habit: g.habitId, until: g.clearedUntilMillis, pkgs: sorted(g.pkgs) }),
  (o) => {
    const pkgs = strList(o.pkgs);
    if (!isStr(o.habit) || o.habit === "" || !pkgs || pkgs.length === 0) return null;
    if (o.until !== undefined && o.until !== null && !isInt(o.until)) return null;
    return {
      habitId: o.habit,
      clearedUntilMillis: isInt(o.until) ? o.until : null,
      pkgs: sorted([...new Set(pkgs)]),
    };
  },
  () => null,
);

/** Every codec by the name used in the golden fixtures. */
export const codecs: Record<string, Codec<unknown>> = {
  event,
  stay,
  session,
  sessionRecord,
  nudge,
  pause,
  pauseRecord,
  payment,
  schedule,
  limit,
  widget,
  habitGate,
} as Record<string, Codec<unknown>>;

/** Parses [line] as [kind] (current or old format) and writes it back in the current format. */
export function normalize(kind: string, raw: string): string | null {
  const c = codecs[kind];
  const v = c?.parse(raw);
  return v === null || v === undefined ? null : c.encode(v);
}

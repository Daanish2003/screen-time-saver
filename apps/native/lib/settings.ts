/** Owner-tunable rules. SQLite (`setting` table) is the source of truth; the service gets a mirror. */
export interface Settings {
  /** Length of a Pass, in minutes. */
  passMinutes: number;
  /** Passes allowed per app per day. */
  dailyCap: number;
  /** Seconds the block screen makes the owner wait before Continue. */
  countdownSeconds: number;
  nudgesEnabled: boolean;
  /** Nudge after this many minutes of continuous use of a Block. */
  nudgeContinuousMinutes: number;
  /** Nudge after this many opens of a Block in an hour. */
  nudgeOpensPerHour: number;
  sundayReportEnabled: boolean;
  /** Daily screen-time goal, in minutes. Read by the app only; not mirrored to the service. */
  dailyGoalMinutes: number;
}

export type NumericKey =
  | "passMinutes"
  | "dailyCap"
  | "countdownSeconds"
  | "nudgeContinuousMinutes"
  | "nudgeOpensPerHour"
  | "dailyGoalMinutes";

export const DEFAULT_SETTINGS: Settings = {
  passMinutes: 5,
  dailyCap: 3,
  countdownSeconds: 10,
  nudgesEnabled: true,
  nudgeContinuousMinutes: 10,
  nudgeOpensPerHour: 6,
  sundayReportEnabled: true,
  dailyGoalMinutes: 180,
};

/** Sane ranges; passMinutes, dailyCap and countdownSeconds match PassSettings in the Kotlin engine. */
export const RANGES: Record<NumericKey, { min: number; max: number }> = {
  passMinutes: { min: 1, max: 30 },
  dailyCap: { min: 1, max: 10 },
  countdownSeconds: { min: 0, max: 60 },
  nudgeContinuousMinutes: { min: 1, max: 120 },
  nudgeOpensPerHour: { min: 1, max: 60 },
  dailyGoalMinutes: { min: 15, max: 720 },
};

const NUMERIC_KEYS = Object.keys(RANGES) as NumericKey[];
const BOOLEAN_KEYS = ["nudgesEnabled", "sundayReportEnabled"] as const;

function clampNumber(key: NumericKey, value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SETTINGS[key];
  const { min, max } = RANGES[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Fills gaps with defaults and forces every value into range. */
export function validateSettings(input: Partial<Settings>): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  for (const k of NUMERIC_KEYS) out[k] = clampNumber(k, input[k]);
  for (const k of BOOLEAN_KEYS) {
    out[k] = typeof input[k] === "boolean" ? input[k] : DEFAULT_SETTINGS[k];
  }
  return out;
}

/** Steps one numeric setting by [delta], staying in range. */
export function adjust(s: Settings, key: NumericKey, delta: number): Settings {
  return validateSettings({ ...s, [key]: s[key] + delta });
}

/** Key/value rows as stored in SQLite. */
export function encodeSettings(s: Settings): Record<string, string> {
  const v = validateSettings(s);
  const rows: Record<string, string> = {};
  for (const k of NUMERIC_KEYS) rows[k] = String(v[k]);
  for (const k of BOOLEAN_KEYS) rows[k] = v[k] ? "1" : "0";
  return rows;
}

export function decodeSettings(rows: Record<string, string>): Settings {
  const partial: Partial<Settings> = {};
  for (const k of NUMERIC_KEYS) {
    if (k in rows && rows[k].trim() !== "") partial[k] = Number(rows[k]);
  }
  for (const k of BOOLEAN_KEYS) {
    if (rows[k] === "1") partial[k] = true;
    else if (rows[k] === "0") partial[k] = false;
  }
  return validateSettings(partial);
}

/** What the native module is told, grouped by call. Always validated. */
export function mirrorPayload(s: Settings) {
  const v = validateSettings(s);
  return {
    pass: {
      passMinutes: v.passMinutes,
      dailyCap: v.dailyCap,
      countdownSeconds: v.countdownSeconds,
    },
    nudge: {
      enabled: v.nudgesEnabled,
      continuousMinutes: v.nudgeContinuousMinutes,
      opensPerHour: v.nudgeOpensPerHour,
    },
    sundayReportEnabled: v.sundayReportEnabled,
  };
}

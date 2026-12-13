import Blocker from "../../modules/blocker";
import {
  DEFAULT_SETTINGS,
  decodeSettings,
  encodeSettings,
  mirrorPayload,
  validateSettings,
  type Settings,
} from "../settings";
import { getDb } from "./index";

export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM setting",
  );
  return decodeSettings(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

/** Pushes the validated settings to the service (Pass rules, Nudges, Sunday report). */
export function mirrorSettings(settings: Settings = DEFAULT_SETTINGS) {
  const p = mirrorPayload(settings);
  Blocker.setPassSettings(p.pass.passMinutes, p.pass.dailyCap, p.pass.countdownSeconds);
  Blocker.setNudgeSettings(p.nudge.enabled, p.nudge.continuousMinutes, p.nudge.opensPerHour);
  Blocker.setSundayReportEnabled(p.sundayReportEnabled);
}

/** Validates, stores in SQLite, then mirrors. Returns what was actually stored. */
export async function saveSettings(next: Settings): Promise<Settings> {
  const settings = validateSettings(next);
  const db = await getDb();
  for (const [key, value] of Object.entries(encodeSettings(settings))) {
    await db.runAsync("INSERT OR REPLACE INTO setting (key, value) VALUES (?, ?)", key, value);
  }
  mirrorSettings(settings);
  return settings;
}

/** App open: SQLite wins, so the service always follows it. */
export async function mirrorStoredSettings() {
  mirrorSettings(await loadSettings());
}

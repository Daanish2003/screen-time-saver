import Blocker from "../../modules/blocker";
import { syncReminders } from "../reminder-runtime";
import { mirrorHabitGates } from "./habit-gates";
import { loadOwnerExempt } from "./exempt-store";
import { mirrorBlocklist, mirrorLimits, mirrorSites } from "./rules";
import { mirrorSchedules } from "./schedules";
import { mirrorStoredSettings } from "./settings";

/** After an import: push every SQLite-backed list and setting to the service mirror. */
export async function mirrorAfterImport() {
  await mirrorBlocklist();
  await mirrorSites();
  await mirrorLimits();
  await mirrorSchedules();
  await mirrorStoredSettings();
  Blocker.setExemptApps(await loadOwnerExempt());
  await mirrorHabitGates();
  await syncReminders();
}

import { reporter } from "../log";

/**
 * Re-derives progress (and so re-mirrors the Streak to the block screen) after something that can
 * change the Streak: Limits edited, Pause started or ended, the app returning to the foreground.
 * Imported lazily: progress.ts depends on rules.ts, which calls this.
 */
export function mirrorStreakSoon(): void {
  import("./progress").then((m) => m.refreshProgress()).catch(reporter("streak"));
}

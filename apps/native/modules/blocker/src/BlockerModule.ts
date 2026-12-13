import { NativeModule, requireNativeModule } from "expo";

declare class BlockerModule extends NativeModule<{}> {
  /** Replaces the Blocklist (Android package names). Mirrored to SharedPreferences. */
  setBlocklist(packages: string[]): void;
  getBlocklist(): string[];
  /** Replaces Limits as "MINUTES|OPENS value perOpenMinutesOr0 pkg,pkg" lines (Group members resolved). */
  setLimits(lines: string[]): void;
  /** Streak shown on the block screen (0 until the Streak ticket writes it). */
  setStreak(n: number): void;
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  /** Epoch millis of the service's last Heartbeat, or null if it never ran. */
  getHeartbeat(): number | null;
  isUsageAccessGranted(): boolean;
  openUsageAccessSettings(): void;
  showBlockingOffNotification(): void;
  cancelBlockingOffNotification(): void;
  /** Arms the Sunday-evening report notification (works with the app closed; re-armed after boot). No-op while disabled. */
  scheduleSundayReport(): void;
  /** Settings toggle: enabling arms the alarm, disabling cancels it. On by default. */
  setSundayReportEnabled(enabled: boolean): void;
  isSundayReportEnabled(): boolean;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  /** Queued Block events as "<epochMillis> <package> <OUTCOME> [reason]", oldest first. */
  getBlockEvents(): string[];
  /** Removes the first [count] queued events once they are safely stored. */
  removeBlockEvents(count: number): void;
  /** Queued Stays as "<startMillis> <endMillis> <package>", oldest first. */
  getStays(): string[];
  removeStays(count: number): void;
  /** Launchable apps as "<package>\t<label>" sorted by label. */
  getInstalledApps(): string[];
  /** Foreground millis per package since local midnight (UsageStats); {} without Usage access. */
  getUsageTodayMs(): Record<string, number>;
  /** Starts a Focus Session (or Beast Mode); false if one is already running. Native owns the timer. */
  startSession(mode: "FOCUS" | "BEAST", minutes: number): boolean;
  /** "<MODE> <startMillis> <plannedMillis>" while a session runs, else null. */
  getSession(): string | null;
  /** Ends a Focus Session early; always false in Beast Mode. */
  endSessionEarly(): boolean;
  /** Shows the native emergency-exit screen (hold 30 s, type the phrase); false outside Beast Mode. */
  showEmergencyExit(): boolean;
  /** Finished sessions as "<MODE> <start> <planned> <actual> <OUTCOME>", oldest first. */
  getSessionRecords(): string[];
  removeSessionRecords(count: number): void;
  /** Louder "blocking is off" notification used while a session runs. */
  showSessionAlert(): void;
  /** Focus Session / Beast Mode remove Continue from the block screen. */
  setMode(mode: "NORMAL" | "FOCUS" | "BEAST"): void;
}

export default requireNativeModule<BlockerModule>("Blocker");

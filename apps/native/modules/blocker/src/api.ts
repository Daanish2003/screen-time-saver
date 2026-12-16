/**
 * The native "Blocker" API in cohesive groups (the Kotlin side mirrors them: RulesApi.kt, SchedulesApi.kt,
 * SessionsApi.kt, QueuesApi.kt, HealthApi.kt, SettingsApi.kt). Every string that is a message is a
 * versioned JSON line defined in lib/wire.ts (and the rules-engine `Wire`); parse and write them only
 * through those codecs.
 */

/**
 * Setters that take lists or names validate at the Kotlin boundary (rules-engine `BridgeInput`): malformed
 * input returns false and changes nothing stored.
 */

/** What the service enforces: Blocklist, Limits, Streak and the Focus mode flag. */
export interface RulesApi {
  /** Replaces the Blocklist (Android package names). Mirrored to SharedPreferences; the app in front is re-evaluated at once. */
  setBlocklist(packages: string[]): boolean;
  getBlocklist(): string[];
  /** Replaces the Sites (bare domains; each covers its subdomains). Returns false and stores nothing on a malformed domain. */
  setSites(domains: string[]): boolean;
  getSites(): string[];
  /** Replaces the owner's exempt additions (never blocked, never counted to Limits). */
  setExemptApps(packages: string[]): void;
  /** Runtime-discovered exempt apps as "UPI\t<pkg>", "DIALER\t<pkg>", "SMS\t<pkg>" lines (see lib/exempt parseDiscovered). */
  getDiscoveredExempt(): string[];
  /** Replaces Limits with one `wire.limit` line each (Group members resolved). */
  setLimits(lines: string[]): boolean;
  /** Replaces Habit gates with one `wire.habitGate` line each; re-send whenever a Habit is logged. */
  setHabitGates(lines: string[]): boolean;
  /** Streak shown on the block screen. */
  setStreak(n: number): void;
  /** Focus Session / Beast Mode remove Continue from the block screen. */
  setMode(mode: "NORMAL" | "FOCUS" | "BEAST"): boolean;
}

/** Schedules and Pause mode. */
export interface SchedulesApi {
  /** Replaces Schedules with one `wire.schedule` line each (Group members resolved); the service enforces them. */
  setSchedules(lines: string[]): boolean;
  /** Ids of the Schedules whose window is open right now. */
  getActiveScheduleIds(): string[];
  /** Pause mode: suspends blocks, Limits, Schedules and Nudges. False if already paused or Beast Mode is running. */
  startPause(untilMillis: number | null): boolean;
  endPause(): boolean;
  /** A `wire.pause` line while Pause is on, else null. */
  getPause(): string | null;
}

/** Focus Sessions; native owns the timer. */
export interface SessionsApi {
  /** Starts a Focus Session (or Beast Mode); false if one is already running. */
  startSession(mode: "FOCUS" | "BEAST", minutes: number): boolean;
  /** A `wire.session` line while a session runs, else null. */
  getSession(): string | null;
  /** Ends a Focus Session early; always false in Beast Mode. */
  endSessionEarly(): boolean;
  /** Shows the native emergency-exit screen (hold 30 s, type the phrase); false outside Beast Mode. */
  showEmergencyExit(): boolean;
}

/** Queues drained into SQLite (see lib/drain.ts): lines oldest first; remove drops the first `count`. */
export interface QueuesApi {
  /** `wire.event` lines. */
  getBlockEvents(): string[];
  removeBlockEvents(count: number): void;
  /** `wire.stay` lines. */
  getStays(): string[];
  removeStays(count: number): void;
  /** `wire.sessionRecord` lines. */
  getSessionRecords(): string[];
  removeSessionRecords(count: number): void;
  /** `wire.pauseRecord` lines. */
  getPauseRecords(): string[];
  removePauseRecords(count: number): void;
  /** `wire.nudge` lines. */
  getNudges(): string[];
  removeNudges(count: number): void;
}

/** Whether blocking is on, notifications about it, and device facts. */
export interface HealthApi {
  /** True when both permissions are granted and the foreground service is running. */
  isServiceEnabled(): boolean;
  /** Starts the foreground service if Usage access and Display over other apps are granted; otherwise a no-op. */
  startBlocking(): void;
  /** One tap: starts blocking if it can, else opens the settings screen of the first missing permission. */
  reenableBlocking(): void;
  isOverlayGranted(): boolean;
  openOverlaySettings(): void;
  /** Epoch millis of the service's last Heartbeat, or null if it never ran. */
  getHeartbeat(): number | null;
  isUsageAccessGranted(): boolean;
  openUsageAccessSettings(): void;
  /** True once the owner accepted the system VPN dialog for Site blocking. */
  isSiteVpnConsented(): boolean;
  /** True while the local VPN is running (shows a key icon in the status bar). */
  isSiteBlockingOn(): boolean;
  /** Opens the system VPN consent dialog; poll isSiteVpnConsented() after. No-op if already accepted. */
  requestSiteVpnConsent(): void;
  /** Starts the local VPN (needs consent) and keeps it on across reboots. */
  startSiteBlocking(): void;
  stopSiteBlocking(): void;
  /** True when the owner turned Site blocking on (so a stopped VPN is tampering, not a choice). */
  isSiteBlockingWanted(): boolean;
  /** Epoch millis of the VPN's last Heartbeat, or null if it never ran. */
  getSiteVpnHeartbeat(): number | null;
  /** System Private DNS mode: "off", "opportunistic", "hostname"; null when unreadable. */
  getPrivateDnsMode(): string | null;
  /** Opens the system VPN settings, where Always-on VPN and "Block connections without VPN" live. */
  openVpnSettings(): void;
  showBlockingOffNotification(): void;
  cancelBlockingOffNotification(): void;
  /** Louder "blocking is off" notification used while a session runs. */
  showSessionAlert(): void;
  /** Launchable apps as "<package>\t<label>" sorted by label. */
  getInstalledApps(): string[];
  /** Foreground millis per package since local midnight (UsageStats); {} without Usage access. */
  getUsageTodayMs(): Record<string, number>;
}

/** Settings mirrored for the service, the Sunday report, and the small key/value store. */
export interface SettingsApi {
  /** Mirrors the Nudge toggle and thresholds (defaults: on, 10 minutes continuous, 6 opens in an hour). */
  setNudgeSettings(enabled: boolean, continuousMinutes: number, opensPerHour: number): void;
  /** Pass length (min), daily cap per app and block-screen countdown (s). Clamped natively; defaults 5 / 3 / 10. */
  setPassSettings(passMinutes: number, dailyCap: number, countdownSeconds: number): void;
  /** Arms the Sunday-evening report notification (works with the app closed; re-armed after boot). No-op while disabled. */
  scheduleSundayReport(): void;
  /** Settings toggle: enabling arms the alarm, disabling cancels it. On by default. */
  setSundayReportEnabled(enabled: boolean): void;
  isSundayReportEnabled(): boolean;
  /** Mirrors a `wire.widget` line (Streak, Level, today's time) for the home screen widget, which redraws at once. */
  setWidgetSummary(line: string): void;
  /** Mirrors the "Next up" widget text (a Habit name or "Next habit", its streak, the local day); the widget redraws at once. */
  setNextUpWidget(label: string, streak: number, day: string): void;
  getItem(key: string): string | null;
  setItem(key: string, value: string): boolean;
}

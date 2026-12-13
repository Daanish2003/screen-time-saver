package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.provider.Settings
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.NudgeSettings
import app.screentimesaver.rules.PassSettings
import app.screentimesaver.rules.Pause
import app.screentimesaver.rules.Schedules
import app.screentimesaver.rules.Wire
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS-facing API. The decision logic lives in the plain-Kotlin rules engine, not here. */
class BlockerModule : Module() {
  private val systemClock = SystemClock
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Blocker")

    // Replaces the Blocklist; mirrored to SharedPreferences where the service reads it.
    Function("setBlocklist") { packages: List<String> ->
      BlockerPrefs.saveBlocklist(context, packages)
      // The app in front may have just become blocked (its open raced this mirror): evaluate it now.
      BlockerService.instance?.onRulesChanged()
    }
    Function("getBlocklist") { BlockerPrefs.loadBlocklist(context).packages.sorted() }

    // Limit lines "KIND value perOpen pkg,pkg" (see rules-engine Limit); the service keeps its own counters.
    Function("setLimits") { lines: List<String> ->
      BlockerPrefs.saveLimits(context, lines)
      BlockerService.instance?.onRulesChanged()
    }
    // Streak shown on the block screen; written by the progress ticket (#27).
    Function("setStreak") { n: Int -> BlockerPrefs.setStreak(context, n) }

    Function("isServiceEnabled") { BlockerPrefs.isServiceEnabled(context) }
    Function("openAccessibilitySettings") {
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    Function("getHeartbeat") { BlockerPrefs.lastHeartbeat(context)?.toDouble() }
    Function("isUsageAccessGranted") { BlockerPrefs.isUsageAccessGranted(context) }
    Function("openUsageAccessSettings") {
      context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("showBlockingOffNotification") { BlockingOffNotifier.show(context) }
    Function("showSessionAlert") { BlockingOffNotifier.showSessionAlert(context) }
    Function("cancelBlockingOffNotification") { BlockingOffNotifier.cancel(context) }
    // Small key/value store in the same SharedPreferences (onboarding flag, Unprotected gaps).
    // Sunday report notification (armed on open; toggled from Settings).
    Function("scheduleSundayReport") { SundayReport.schedule(context) }
    Function("setSundayReportEnabled") { enabled: Boolean -> SundayReport.setEnabled(context, enabled) }
    Function("isSundayReportEnabled") { SundayReport.isEnabled(context) }
    Function("getItem") { key: String -> BlockerPrefs.getItem(context, key) }
    Function("setItem") { key: String, value: String -> BlockerPrefs.setItem(context, key, value) }

    // Recorded Block outcomes, newest last, as "<epochMillis> <package> <OUTCOME>".
    // Lines are "<epochMillis> <package> <OUTCOME> [reason]". JS stores them, then removes what it read.
    Function("getBlockEvents") { BlockerPrefs.events(context).map { it.toLine() } }
    Function("removeBlockEvents") { count: Int -> BlockerPrefs.removeEvents(context, count) }

    Function("getStays") { BlockerPrefs.stays(context) }
    Function("removeStays") { count: Int -> BlockerPrefs.removeStays(context, count) }

    // Launchable apps as "<package>\t<label>", own app excluded.
    Function("getInstalledApps") { UsageReader.installedApps(context) }
    // Foreground millis per package since local midnight, from UsageStats (needs Usage access).
    Function("getUsageTodayMs") { UsageReader.todayMs(context) }

    // "NORMAL" | "FOCUS" | "BEAST"; Focus/Beast take away Continue on the block screen.
    // Focus Sessions: the native side owns the timer so the service and Quick Settings tile work with the app closed.
    Function("startSession") { mode: String, minutes: Int ->
      val started = BlockerPrefs.sessions(context).start(Mode.valueOf(mode), minutes) != null
      if (started) FocusCoordinator.sessionChanged(context)
      started
    }
    // "<MODE> <startMillis> <plannedMillis>" or null.
    Function("getSession") { BlockerPrefs.sessions(context).active()?.toLine() }
    Function("endSessionEarly") {
      val ended = BlockerPrefs.sessions(context).endEarly()
      if (ended) FocusCoordinator.sessionChanged(context)
      ended
    }
    Function("showEmergencyExit") { BlockerService.instance?.showEmergencyExit() ?: false }
    // "<MODE> <start> <planned> <actual> <OUTCOME>", oldest first.
    Function("getSessionRecords") { BlockerPrefs.sessions(context).records().map { it.toLine() } }
    Function("removeSessionRecords") { count: Int -> BlockerPrefs.sessions(context).removeRecords(count) }

    // Schedules as "id enabled MODE days start end pkg,pkg" lines (see rules-engine Schedule); the service enforces them.
    Function("setSchedules") { lines: List<String> ->
      BlockerPrefs.saveSchedules(context, lines)
      FocusCoordinator.sessionChanged(context)
    }
    // Ids of the Schedules whose window is open right now.
    Function("getActiveScheduleIds") {
      Schedules.activeIds(systemClock, BlockerPrefs.loadSchedules(context))
    }

    // Pause mode suspends blocks, Limits, Schedules and Nudges. Refused during a Focus Session, Beast Mode or a Schedule running as one.
    Function("startPause") { untilMillis: Double? ->
      val allowed = Pause.canStart(
        BlockerPrefs.sessions(context).mode(),
        Schedules.modeNow(systemClock, BlockerPrefs.loadSchedules(context)),
      )
      val started = allowed && BlockerPrefs.pause(context).start(untilMillis?.toLong())
      if (started) FocusCoordinator.sessionChanged(context)
      started
    }
    Function("endPause") {
      val ended = BlockerPrefs.pause(context).end()
      if (ended) FocusCoordinator.sessionChanged(context)
      ended
    }
    // "<startMillis> [untilMillis]" while paused, else null.
    Function("getPause") {
      val pause = BlockerPrefs.pause(context)
      pause.current()?.let { Wire.pause.encode(Wire.PauseState(it.startMillis, pause.untilMillis())) }
    }
    // Finished Pause periods as "<start> <end>", oldest first.
    Function("getPauseRecords") { BlockerPrefs.pause(context).records().map { it.toLine() } }
    Function("removePauseRecords") { count: Int -> BlockerPrefs.pause(context).removeRecords(count) }

    // Nudges: thresholds mirrored from Settings; ended Nudges as "<shownAt> <pkg> <TRIGGER> <OUTCOME> <bonus 0|1>".
    Function("setNudgeSettings") { enabled: Boolean, continuousMinutes: Int, opensPerHour: Int ->
      BlockerPrefs.setNudgeSettings(context, NudgeSettings(enabled, continuousMinutes, opensPerHour))
    }
    // Pass length (min), daily cap per app, block-screen countdown (s); clamped to sane ranges natively.
    Function("setPassSettings") { passMinutes: Int, dailyCap: Int, countdownSeconds: Int ->
      BlockerPrefs.setPassSettings(context, PassSettings(passMinutes, dailyCap, countdownSeconds))
    }
    Function("getNudges") {
      BlockerPrefs.nudges(context).apply { closeStalePending() }.records().map { it.toLine() }
    }
    Function("removeNudges") { count: Int -> BlockerPrefs.nudges(context).removeRecords(count) }

    Function("setMode") { mode: String -> BlockerPrefs.setMode(context, Mode.valueOf(mode)) }
  }
}

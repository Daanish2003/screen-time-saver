package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.provider.Settings
import app.screentimesaver.rules.Mode
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS-facing API. The decision logic lives in the plain-Kotlin rules engine, not here. */
class BlockerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Blocker")

    // Replaces the Blocklist; mirrored to SharedPreferences where the service reads it.
    Function("setBlocklist") { packages: List<String> -> BlockerPrefs.saveBlocklist(context, packages) }
    Function("getBlocklist") { BlockerPrefs.loadBlocklist(context).packages.sorted() }

    // Limit lines "KIND value perOpen pkg,pkg" (see rules-engine Limit); the service keeps its own counters.
    Function("setLimits") { lines: List<String> -> BlockerPrefs.saveLimits(context, lines) }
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

    Function("setMode") { mode: String -> BlockerPrefs.setMode(context, Mode.valueOf(mode)) }
  }
}

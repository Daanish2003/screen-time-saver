package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Whether blocking is on (service, Heartbeat, Usage access), the notifications about it, and device facts. */
internal fun ModuleDefinitionBuilder.healthApi(context: () -> Context) {
  Function("isServiceEnabled") { BlockerPrefs.isServiceEnabled(context()) }
  Function("openAccessibilitySettings") {
    context().startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  Function("getHeartbeat") { BlockerPrefs.lastHeartbeat(context())?.toDouble() }
  Function("isUsageAccessGranted") { BlockerPrefs.isUsageAccessGranted(context()) }
  Function("openUsageAccessSettings") {
    context().startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  Function("showBlockingOffNotification") { BlockingOffNotifier.show(context()) }
  Function("showSessionAlert") { BlockingOffNotifier.showSessionAlert(context()) }
  Function("cancelBlockingOffNotification") { BlockingOffNotifier.cancel(context()) }

  // Launchable apps as "<package>\t<label>", own app excluded.
  Function("getInstalledApps") { UsageReader.installedApps(context()) }
  // Foreground millis per package since local midnight, from UsageStats (needs Usage access).
  Function("getUsageTodayMs") { UsageReader.todayMs(context()) }
}

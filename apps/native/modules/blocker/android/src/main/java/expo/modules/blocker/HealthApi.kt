package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.provider.Settings
import app.screentimesaver.rules.BlockingStatus
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Whether blocking is on (service, Heartbeat, Usage access), the notifications about it, and device facts. */
internal fun ModuleDefinitionBuilder.healthApi(context: () -> Context) {
  Function("isServiceEnabled") { BlockerPrefs.isServiceEnabled(context()) }
  Function("startBlocking") { BlockerService.start(context()) }
  Function("reenableBlocking") {
    val c = context()
    when ((BlockerPrefs.status(c) as? BlockingStatus.Off)?.fix) {
      BlockingStatus.Fix.USAGE_ACCESS ->
        c.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      BlockingStatus.Fix.OVERLAY ->
        c.startActivity(BlockingOffNotifier.overlaySettingsIntent(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      BlockingStatus.Fix.RESTART -> BlockerService.start(c)
      null -> {}
    }
  }
  Function("isOverlayGranted") { BlockerPrefs.isOverlayGranted(context()) }
  Function("openOverlaySettings") {
    val c = context()
    c.startActivity(BlockingOffNotifier.overlaySettingsIntent(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  Function("getHeartbeat") { BlockerPrefs.lastHeartbeat(context())?.toDouble() }
  Function("isUsageAccessGranted") { BlockerPrefs.isUsageAccessGranted(context()) }
  Function("openUsageAccessSettings") {
    context().startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  // The status notification follows the real status; both calls just refresh it.
  Function("showBlockingOffNotification") { BlockingOffNotifier.refresh(context()) }
  Function("showSessionAlert") { BlockingOffNotifier.showSessionAlert(context()) }
  Function("cancelBlockingOffNotification") { BlockingOffNotifier.refresh(context()) }

  // Launchable apps as "<package>\t<label>", own app excluded.
  Function("getInstalledApps") { UsageReader.installedApps(context()) }
  // Foreground millis per package since local midnight, from UsageStats (needs Usage access).
  Function("getUsageTodayMs") { UsageReader.todayMs(context()) }
}

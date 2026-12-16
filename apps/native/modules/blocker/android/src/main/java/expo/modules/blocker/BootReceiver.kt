package expo.modules.blocker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.screentimesaver.rules.BlockingStatus

/** After boot: record the outage, restart the blocking service, and keep the status notification honest. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
    // Record the outage so far even if the app is not opened before the service comes back.
    BlockerPrefs.recordGapIfStale(context)
    BlockerService.start(context)
    SiteVpnService.startIfEnabled(context)
    // If a permission was lost meanwhile, the service did not start: show the one-tap "off" state.
    val s = BlockerPrefs.status(context)
    if (BlockerService.missingPermission(s) != null || (s is BlockingStatus.Off && s.fix == BlockingStatus.Fix.SITE_VPN)) BlockingOffNotifier.refresh(context)
    SundayReport.schedule(context) // alarms do not survive a reboot
  }
}

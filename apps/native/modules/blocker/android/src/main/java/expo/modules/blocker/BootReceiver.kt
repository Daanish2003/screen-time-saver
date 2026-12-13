package expo.modules.blocker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Health check after boot: warn if the Accessibility Service did not come back. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
    // Record the outage so far even if the app is not opened before the service comes back.
    BlockerPrefs.recordGapIfStale(context)
    if (BlockerPrefs.isServiceEnabled(context)) BlockingOffNotifier.cancel(context)
    else BlockingOffNotifier.show(context)
    SundayReport.schedule(context) // alarms do not survive a reboot
  }
}

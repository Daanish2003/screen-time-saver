package expo.modules.blocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import app.screentimesaver.rules.NudgeTrigger
import app.screentimesaver.rules.Nudges

/** The Nudge notification with its Block for 30 min and Dismiss actions. */
object NudgeNotifier {
  private const val CHANNEL = "nudges"
  const val ACTION_BLOCK = "expo.modules.blocker.NUDGE_BLOCK"
  const val ACTION_DISMISS = "expo.modules.blocker.NUDGE_DISMISS"
  const val EXTRA_PKG = "pkg"

  private fun id(pkg: String) = 5000 + (pkg.hashCode() and 0xffff)

  private fun label(c: Context, pkg: String): String = runCatching {
    c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pkg, 0)).toString()
  }.getOrDefault(pkg)

  private fun action(c: Context, pkg: String, action: String): PendingIntent =
    PendingIntent.getBroadcast(
      c, id(pkg) * 2 + if (action == ACTION_BLOCK) 0 else 1,
      Intent(action).setComponent(ComponentName(c, NudgeReceiver::class.java)).putExtra(EXTRA_PKG, pkg),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

  fun show(c: Context, pkg: String, trigger: NudgeTrigger) {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "Nudges", NotificationManager.IMPORTANCE_HIGH))
    val name = label(c, pkg)
    val text = when (trigger) {
      NudgeTrigger.CONTINUOUS -> "You have been in $name for a while."
      NudgeTrigger.OPENS -> "You keep opening $name."
    }
    val n = Notification.Builder(c, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Take a breather?")
      .setContentText(text)
      .setAutoCancel(true)
      // Past the response window the Nudge is moot; take it down.
      .setTimeoutAfter(Nudges.RESPONSE_WINDOW_MILLIS)
      .addAction(Notification.Action.Builder(null, "Block for 30 min", action(c, pkg, ACTION_BLOCK)).build())
      .addAction(Notification.Action.Builder(null, "Dismiss", action(c, pkg, ACTION_DISMISS)).build())
      .build()
    // Silently a no-op when POST_NOTIFICATIONS is not granted.
    runCatching { nm.notify(id(pkg), n) }
  }

  fun cancel(c: Context, pkg: String) {
    (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(id(pkg))
  }
}

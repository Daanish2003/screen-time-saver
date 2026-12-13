package expo.modules.blocker

import android.app.NotificationChannel
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.provider.Settings

/** The persistent "Blocking is off, tap to re-enable" notification. */
object BlockingOffNotifier {
  private const val CHANNEL = "blocking_off"
  private const val ID = 4201

  fun show(c: Context) {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL, "Blocking status", NotificationManager.IMPORTANCE_HIGH),
    )
    val tap = PendingIntent.getActivity(
      c, 0,
      Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val n = Notification.Builder(c, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_dialog_alert)
      .setContentTitle("Blocking is off")
      .setContentText("Tap to re-enable")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(tap)
      .build()
    // Silently a no-op when POST_NOTIFICATIONS is not granted.
    runCatching { nm.notify(ID, n) }
  }

  fun cancel(c: Context) {
    (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(ID)
  }
}

package expo.modules.blocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import app.screentimesaver.rules.IntentNote

/** The prompt shown when a Pass ends: what the owner said they would do. Only when a note was entered. */
object IntentNotifier {
  private const val CHANNEL = "intent_checkin"

  fun show(c: Context, pkg: String, note: String?) {
    if (note == null) return
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "Intent check-in", NotificationManager.IMPORTANCE_DEFAULT))
    val label = runCatching {
      c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pkg, 0)).toString()
    }.getOrDefault(pkg)
    val n = Notification.Builder(c, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Pass ended: $label")
      .setContentText(IntentNote.promptText(note) + ". Did you?")
      .setAutoCancel(true)
      .build()
    // Silently a no-op when POST_NOTIFICATIONS is not granted.
    runCatching { nm.notify(6000 + (pkg.hashCode() and 0xffff), n) }
  }
}

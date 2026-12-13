package expo.modules.blocker

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.Calendar

/**
 * The Sunday report notification. An inexact alarm (no special permission) fires [ReportReceiver]
 * on Sunday evening even when the app is closed; BootReceiver re-arms it after a reboot.
 * Toggle with [setEnabled] (Settings, #31); the choice is stored under kv key "sunday_report_enabled".
 */
object SundayReport {
  const val ACTION = "expo.modules.blocker.SUNDAY_REPORT"
  private const val CHANNEL = "sunday_report"
  private const val NOTIFICATION_ID = 4202
  private const val KEY = "sunday_report_enabled"
  private const val HOUR = 18

  fun isEnabled(c: Context) = BlockerPrefs.getItem(c, KEY) != "0"

  fun setEnabled(c: Context, enabled: Boolean) {
    BlockerPrefs.setItem(c, KEY, if (enabled) "1" else "0")
    if (enabled) schedule(c) else cancel(c)
  }

  /** The next Sunday at 18:00 local time strictly after [from]. */
  fun nextSunday(from: Long): Long {
    val cal = Calendar.getInstance().apply {
      timeInMillis = from
      set(Calendar.HOUR_OF_DAY, HOUR); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
      while (get(Calendar.DAY_OF_WEEK) != Calendar.SUNDAY || timeInMillis <= from) add(Calendar.DAY_OF_YEAR, 1)
    }
    return cal.timeInMillis
  }

  private fun pending(c: Context) = PendingIntent.getBroadcast(
    c, 0,
    Intent(ACTION).setClass(c, ReportReceiver::class.java),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )

  /** Arms the next alarm (replacing any earlier one); a no-op while disabled. */
  fun schedule(c: Context) {
    if (!isEnabled(c)) return
    val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextSunday(System.currentTimeMillis()), pending(c))
  }

  fun cancel(c: Context) {
    (c.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pending(c))
  }

  fun notifyNow(c: Context) {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL, "Weekly report", NotificationManager.IMPORTANCE_DEFAULT),
    )
    val open = c.packageManager.getLaunchIntentForPackage(c.packageName)
    val tap = PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val n = Notification.Builder(c, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_menu_recent_history)
      .setContentTitle("Your week is ready")
      .setContentText("See how your week went and share your summary.")
      .setAutoCancel(true)
      .setContentIntent(tap)
      .build()
    runCatching { nm.notify(NOTIFICATION_ID, n) }
  }
}

class ReportReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != SundayReport.ACTION) return
    if (SundayReport.isEnabled(context)) SundayReport.notifyNow(context)
    SundayReport.schedule(context) // next week
  }
}

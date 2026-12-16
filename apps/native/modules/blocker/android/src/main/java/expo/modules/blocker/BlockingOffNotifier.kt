package expo.modules.blocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import app.screentimesaver.rules.BlockingStatus

/**
 * The quiet, persistent status notification. While blocking is on it is the foreground service's
 * notification; when it is off it stays (same id) and one tap fixes the cause: the missing permission's
 * settings screen, or a restart of the service when both permissions are fine.
 */
object BlockingOffNotifier {
  private const val CHANNEL = "blocking_status"
  const val ID = 4201

  private fun channel(c: Context) {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "Blocking status", NotificationManager.IMPORTANCE_LOW))
  }

  private fun builder(c: Context, title: String, text: String, tap: PendingIntent) =
    Notification.Builder(c, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setContentTitle(title)
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setContentIntent(tap)

  private fun activity(c: Context, intent: Intent) =
    PendingIntent.getActivity(c, 0, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

  /**
   * "Blocking is on": tapping opens the app; the action starts Payment mode. Used as the foreground
   * service notification. While Payment mode is open it says so and offers no second start.
   */
  fun buildOn(c: Context): Notification {
    channel(c)
    val open = c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent()
    val paying = BlockerPrefs.payment(c).isActive()
    val b = if (paying) {
      builder(c, "Payment mode: blocking paused", "Blocking resumes by itself within 60 s", activity(c, open))
    } else {
      builder(c, "Blocking is on", "Stillquest is guarding your blocked apps", activity(c, open))
    }
    if (!paying) {
      val pay = PendingIntent.getForegroundService(
        c, 2, BlockerService.startIntent(c).setAction(BlockerService.ACTION_PAYMENT),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
      b.addAction(Notification.Action.Builder(null, "I'm paying: pause 60 s", pay).build())
    }
    return b.build()
  }

  /**
   * The one place a [BlockingStatus.Fix] becomes an action: the settings screen for a missing permission,
   * or the service start for RESTART. Adding a Fix means one new branch here.
   */
  fun fixIntent(c: Context, fix: BlockingStatus.Fix): Intent = when (fix) {
    BlockingStatus.Fix.USAGE_ACCESS -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
    BlockingStatus.Fix.OVERLAY -> overlaySettingsIntent(c)
    BlockingStatus.Fix.RESTART -> BlockerService.startIntent(c)
    // The system VPN dialog when consent was lost; otherwise the VPN service itself is started.
    BlockingStatus.Fix.SITE_VPN -> SiteVpnService.consentIntent(c) ?: Intent(c, SiteVpnService::class.java)
  }

  /** True when the fix opens a screen, false when it starts a service. */
  private fun opensScreen(c: Context, fix: BlockingStatus.Fix) =
    if (fix == BlockingStatus.Fix.SITE_VPN) SiteVpnService.consentIntent(c) != null else fix.needsPermission

  /** "Blocking is off": tapping applies [fix] in one tap. */
  fun buildOff(
    c: Context,
    fix: BlockingStatus.Fix,
    title: String = "Blocking is off",
    text: String = if (fix == BlockingStatus.Fix.SITE_VPN) "Website blocking is off. Tap to turn it back on" else "Tap to turn it back on",
  ): Notification {
    channel(c)
    val intent = fixIntent(c, fix)
    val tap = if (opensScreen(c, fix)) activity(c, intent) else PendingIntent.getForegroundService(
      c, 1, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    return builder(c, title, text, tap).build()
  }

  fun overlaySettingsIntent(c: Context): Intent =
    Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${c.packageName}"))

  private fun notify(c: Context, n: Notification) {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    // Silently a no-op when POST_NOTIFICATIONS is not granted.
    runCatching { nm.notify(ID, n) }
  }

  /** Brings the notification in step with the current status. */
  fun refresh(c: Context) {
    when (val s = BlockerPrefs.status(c)) {
      BlockingStatus.On -> notify(c, buildOn(c))
      is BlockingStatus.Off -> notify(c, buildOff(c, s.fix))
    }
  }

  /** Louder wording raised while a Focus Session or Beast Mode is running and blocking went off. */
  fun showSessionAlert(c: Context) {
    val s = BlockerPrefs.status(c)
    if (s is BlockingStatus.Off) {
      notify(c, buildOff(c, s.fix, "Focus Session: blocking is off", "Your session is not protected. Tap to turn it back on."))
    }
  }
}

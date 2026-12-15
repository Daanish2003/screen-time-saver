package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.provider.Telephony
import android.telecom.TelecomManager
import app.screentimesaver.rules.ExemptApps
import app.screentimesaver.rules.ExemptReason

/**
 * Resolves the exempt apps (ticket #54, SPEC-v2 section 4) on the device: the bundled list, apps that
 * handle `upi://pay`, the default dialer and SMS app, and the owner's additions.
 *
 * Package visibility: the manifest `<queries>` declares the `upi://pay` and SMS_DELIVER intents, so no
 * QUERY_ALL_PACKAGES is needed (research/exempt-list, docs/exempt-list-research.md). The discovery
 * result is cached for [TTL_MS] because the service asks on every foreground change.
 */
object ExemptResolver {
  private const val TTL_MS = 60_000L

  private data class Discovered(val upi: List<String>, val dialer: String?, val sms: String?, val at: Long)

  @Volatile private var cache: Discovered? = null

  /** Forget runtime discovery, e.g. after the owner changes defaults or installs an app. */
  fun invalidate() { cache = null }

  private fun discovered(c: Context): Discovered {
    val now = SystemClock.elapsedRealtime()
    cache?.let { if (now - it.at < TTL_MS) return it }
    val upi = runCatching {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay"))
      c.packageManager.queryIntentActivities(intent, 0).map { it.activityInfo.packageName }.distinct()
    }.getOrDefault(emptyList())
    val dialer = runCatching {
      (c.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).defaultDialerPackage
    }.getOrNull()
    val sms = runCatching { Telephony.Sms.getDefaultSmsPackage(c) }.getOrNull()
    return Discovered(upi, dialer, sms, now).also { cache = it }
  }

  fun reasons(c: Context): Map<String, ExemptReason> {
    val d = discovered(c)
    return ExemptApps.reasons(
      upiDiscovered = d.upi,
      defaultDialer = d.dialer,
      defaultSms = d.sms,
      owner = BlockerPrefs.loadExemptOwner(c),
    )
  }

  fun exempt(c: Context): Set<String> = reasons(c).keys

  /** Lines "UPI\t<pkg>", "DIALER\t<pkg>", "SMS\t<pkg>" for the app to merge and display. */
  fun discoveredLines(c: Context): List<String> {
    invalidate()
    val d = discovered(c)
    return d.upi.map { "UPI\t$it" } + listOfNotNull(d.dialer?.let { "DIALER\t$it" }, d.sms?.let { "SMS\t$it" })
  }
}

package expo.modules.blocker

import android.app.AppOpsManager
import android.content.Context
import android.os.Process
import android.provider.Settings
import app.screentimesaver.rules.BlockEvent
import app.screentimesaver.rules.Blocklist

/** SharedPreferences mirror shared by the Expo module (JS side) and the AccessibilityService. */
object BlockerPrefs {
  private const val FILE = "blocker"
  private const val MAX_EVENTS = 500

  private fun prefs(c: Context) = c.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun saveBlocklist(c: Context, packages: List<String>) {
    prefs(c).edit().putStringSet("blocklist", Blocklist.of(packages).packages).apply()
  }

  fun loadBlocklist(c: Context): Blocklist =
    Blocklist.of(prefs(c).getStringSet("blocklist", emptySet()) ?: emptySet())

  @Synchronized
  fun recordEvent(c: Context, event: BlockEvent) {
    val lines = events(c).map { it.toLine() } + event.toLine()
    prefs(c).edit().putString("events", lines.takeLast(MAX_EVENTS).joinToString("\n")).apply()
  }

  fun events(c: Context): List<BlockEvent> =
    (prefs(c).getString("events", "") ?: "").lines().mapNotNull { BlockEvent.parse(it) }

  fun isServiceEnabled(c: Context): Boolean {
    val enabled = Settings.Secure.getString(c.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
    val me = "${c.packageName}/${BlockerService::class.java.name}"
    return enabled.split(':').any { it.equals(me, ignoreCase = true) }
  }

  fun writeHeartbeat(c: Context, nowMillis: Long = System.currentTimeMillis()) {
    prefs(c).edit().putLong("heartbeat", nowMillis).apply()
  }

  /** Epoch millis of the service's last Heartbeat, or null if it never ran. */
  fun lastHeartbeat(c: Context): Long? = prefs(c).getLong("heartbeat", -1L).takeIf { it >= 0 }

  fun getItem(c: Context, key: String): String? = prefs(c).getString("kv_$key", null)
  fun setItem(c: Context, key: String, value: String) {
    prefs(c).edit().putString("kv_$key", value).apply()
  }

  @Suppress("DEPRECATION")
  fun isUsageAccessGranted(c: Context): Boolean {
    val ops = c.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName) ==
      AppOpsManager.MODE_ALLOWED
  }
}

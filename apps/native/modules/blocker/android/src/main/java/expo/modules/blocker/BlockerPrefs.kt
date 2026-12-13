package expo.modules.blocker

import android.app.AppOpsManager
import android.content.Context
import android.os.Process
import android.provider.Settings
import app.screentimesaver.rules.BlockEvent
import app.screentimesaver.rules.Blocklist
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.PassStore

/** SharedPreferences mirror shared by the Expo module (JS side) and the AccessibilityService. */
object BlockerPrefs {
  private const val FILE = "blocker"
  private const val MAX_EVENTS = 500
  private const val MAX_STAYS = 5000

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

  /** Removes the first [count] queued events (already stored by JS), keeping any added since. */
  @Synchronized
  fun removeEvents(c: Context, count: Int) {
    val lines = events(c).map { it.toLine() }.drop(count)
    prefs(c).edit().putString("events", lines.joinToString("\n")).apply()
  }

  /** Stays ("<startMillis> <endMillis> <package>"), oldest first; the app rolls them into daily totals. */
  @Synchronized
  fun recordStay(c: Context, pkg: String, startMillis: Long, endMillis: Long) {
    if (endMillis <= startMillis) return
    val lines = stays(c) + "$startMillis $endMillis $pkg"
    prefs(c).edit().putString("stays", lines.takeLast(MAX_STAYS).joinToString("\n")).apply()
  }

  fun stays(c: Context): List<String> =
    (prefs(c).getString("stays", "") ?: "").lines().filter { it.isNotBlank() }

  @Synchronized
  fun removeStays(c: Context, count: Int) {
    prefs(c).edit().putString("stays", stays(c).drop(count).joinToString("\n")).apply()
  }

  /** Focus Session / Beast Mode state, set by the app (Focus tickets own the writer). */
  fun mode(c: Context): Mode =
    Mode.entries.firstOrNull { it.name == prefs(c).getString("mode", "NORMAL") } ?: Mode.NORMAL

  fun setMode(c: Context, mode: Mode) { prefs(c).edit().putString("mode", mode.name).apply() }

  /** Pass grant times per app, so Passes and the daily cap survive service restarts. */
  class Passes(private val c: Context) : PassStore {
    override fun grants(pkg: String): List<Long> =
      (prefs(c).getString("passes_$pkg", "") ?: "").split(',').mapNotNull { it.toLongOrNull() }

    @Synchronized
    override fun add(pkg: String, atMillis: Long) {
      val kept = (grants(pkg) + atMillis).takeLast(50)
      prefs(c).edit().putString("passes_$pkg", kept.joinToString(",")).apply()
    }
  }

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

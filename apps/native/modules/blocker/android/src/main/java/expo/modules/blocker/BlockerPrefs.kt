package expo.modules.blocker

import android.content.Context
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
}

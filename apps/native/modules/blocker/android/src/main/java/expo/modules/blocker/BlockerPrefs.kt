package expo.modules.blocker

import android.content.Context
import android.provider.Settings

// SPIKE (throwaway): shared state between the Expo module (JS side) and the AccessibilityService.
object BlockerPrefs {
  private const val FILE = "blocker_spike"
  private const val MAX_EVENTS = 300

  data class Config(val blocklist: Set<String>, val mode: String)

  private fun prefs(c: Context) = c.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun save(c: Context, blocklist: List<String>, mode: String) {
    prefs(c).edit().putStringSet("blocklist", blocklist.toSet()).putString("mode", mode).apply()
  }

  fun load(c: Context): Config {
    val p = prefs(c)
    return Config(p.getStringSet("blocklist", emptySet()) ?: emptySet(), p.getString("mode", "overlay") ?: "overlay")
  }

  fun grantPass(c: Context, pkg: String, minutes: Int) {
    prefs(c).edit().putLong("pass_$pkg", System.currentTimeMillis() + minutes * 60_000L).apply()
  }

  fun hasPass(c: Context, pkg: String) = prefs(c).getLong("pass_$pkg", 0L) > System.currentTimeMillis()

  @Synchronized
  fun log(c: Context, line: String) {
    val p = prefs(c)
    val lines = (p.getString("events", "") ?: "").split("\n").filter { it.isNotEmpty() }.toMutableList()
    lines.add("${System.currentTimeMillis()} $line")
    val trimmed = if (lines.size > MAX_EVENTS) lines.takeLast(MAX_EVENTS) else lines
    p.edit().putString("events", trimmed.joinToString("\n")).apply()
  }

  fun events(c: Context): List<String> =
    (prefs(c).getString("events", "") ?: "").split("\n").filter { it.isNotEmpty() }

  fun clearEvents(c: Context) = prefs(c).edit().remove("events").apply()

  fun isServiceEnabled(c: Context): Boolean {
    val enabled = Settings.Secure.getString(c.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
    val me = "${c.packageName}/expo.modules.blocker.BlockerService"
    return enabled.split(':').any { it.equals(me, ignoreCase = true) }
  }
}

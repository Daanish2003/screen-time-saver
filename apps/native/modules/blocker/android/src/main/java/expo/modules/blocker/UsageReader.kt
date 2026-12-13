package expo.modules.blocker

import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import java.util.Calendar

/** Read-only views over the package manager and UsageStats for the app's Apps and Home screens. */
object UsageReader {
  fun installedApps(c: Context): List<String> {
    val pm = c.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return pm.queryIntentActivities(launcher, 0)
      .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
      .filter { it.first != c.packageName }
      .distinctBy { it.first }
      .sortedBy { it.second.lowercase() }
      .map { "${it.first}\t${it.second}" }
  }

  /** package -> foreground millis since local midnight; empty without Usage access. */
  fun todayMs(c: Context): Map<String, Double> {
    if (!BlockerPrefs.isUsageAccessGranted(c)) return emptyMap()
    val start = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis
    val usm = c.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    return usm.queryAndAggregateUsageStats(start, System.currentTimeMillis())
      .filter { it.value.totalTimeInForeground > 0 }
      .mapValues { it.value.totalTimeInForeground.toDouble() }
  }
}

package expo.modules.blocker

import android.app.AppOpsManager
import android.content.Context
import android.os.Process
import android.provider.Settings
import app.screentimesaver.rules.BlockEvent
import app.screentimesaver.rules.Blocklist
import app.screentimesaver.rules.CounterStore
import app.screentimesaver.rules.Counts
import app.screentimesaver.rules.Limit
import app.screentimesaver.rules.Clock
import app.screentimesaver.rules.FocusSession
import app.screentimesaver.rules.FocusSessions
import app.screentimesaver.rules.SessionRecord
import app.screentimesaver.rules.SessionStore
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.PassStore
import app.screentimesaver.rules.Pause
import app.screentimesaver.rules.PausePeriod
import app.screentimesaver.rules.PauseStore
import app.screentimesaver.rules.Schedule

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

  /** Limits mirrored by the app (group members already resolved), one per line. */
  fun saveLimits(c: Context, lines: List<String>) {
    prefs(c).edit().putString("limits", lines.joinToString("\n")).apply()
  }

  fun loadLimits(c: Context): List<Limit> =
    (prefs(c).getString("limits", "") ?: "").lines().mapNotNull { Limit.parse(it) }

  /** Schedules mirrored by the app (Group members resolved), one per line; see rules-engine Schedule. */
  fun saveSchedules(c: Context, lines: List<String>) {
    prefs(c).edit().putString("schedules", lines.joinToString("\n")).apply()
  }

  fun loadSchedules(c: Context): List<Schedule> =
    (prefs(c).getString("schedules", "") ?: "").lines().mapNotNull { Schedule.parse(it) }

  private val systemClock = object : Clock { override fun nowMillis() = System.currentTimeMillis() }

  /** Pause mode rules over the SharedPreferences-backed store. */
  fun pause(c: Context): Pause = Pause(systemClock, PrefsPauseStore(c))

  /** The open Pause ("start [until]") and unsent finished periods ("start end"). */
  class PrefsPauseStore(private val c: Context) : PauseStore {
    override fun current(): Pair<PausePeriod, Long?>? {
      val p = (prefs(c).getString("pause", null) ?: return null).trim().split(' ')
      val start = p.getOrNull(0)?.toLongOrNull() ?: return null
      return PausePeriod(start, null) to p.getOrNull(1)?.toLongOrNull()
    }

    override fun setCurrent(period: PausePeriod?, untilMillis: Long?) {
      prefs(c).edit().apply {
        if (period == null) remove("pause") else putString("pause", "${period.startMillis} ${untilMillis ?: ""}".trim())
      }.apply()
    }

    override fun records(): List<PausePeriod> =
      (prefs(c).getString("pause_records", "") ?: "").lines().mapNotNull { PausePeriod.parse(it) }

    @Synchronized
    override fun addRecord(period: PausePeriod) {
      val lines = records().map { it.toLine() } + period.toLine()
      prefs(c).edit().putString("pause_records", lines.takeLast(200).joinToString("\n")).apply()
    }

    @Synchronized
    override fun removeRecords(count: Int) {
      prefs(c).edit().putString("pause_records", records().map { it.toLine() }.drop(count).joinToString("\n")).apply()
    }
  }

  /** Current Streak, mirrored by the app for the block screen (ticket #27 writes it). */
  fun streak(c: Context): Int = prefs(c).getInt("streak", 0)
  fun setStreak(c: Context, n: Int) { prefs(c).edit().putInt("streak", n).apply() }

  /** Usage counters kept by the service: per app "day:ms:opens" entries for the last 8 days. */
  class Counters(private val c: Context) : CounterStore {
    private fun entries(pkg: String): MutableMap<Long, Counts> =
      (prefs(c).getString("counts_$pkg", "") ?: "").split(',').mapNotNull {
        val p = it.split(':')
        if (p.size != 3) null else p[0].toLongOrNull()?.let { d -> d to Counts(p[1].toLongOrNull() ?: 0, p[2].toIntOrNull() ?: 0) }
      }.toMap().toMutableMap()

    override fun get(day: Long, pkg: String): Counts = entries(pkg)[day] ?: Counts(0, 0)

    @Synchronized
    override fun add(day: Long, pkg: String, ms: Long, opens: Int) {
      val e = entries(pkg)
      val cur = e[day] ?: Counts(0, 0)
      e[day] = Counts(cur.ms + ms, cur.opens + opens)
      val kept = e.entries.sortedBy { it.key }.takeLast(8)
      prefs(c).edit().putString("counts_$pkg", kept.joinToString(",") { "${it.key}:${it.value.ms}:${it.value.opens}" }).apply()
    }
  }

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
    sessions(c).mode().takeIf { it != Mode.NORMAL }
      ?: Mode.entries.firstOrNull { it.name == prefs(c).getString("mode", "NORMAL") } ?: Mode.NORMAL

  /** Focus Session / Beast Mode rules over the SharedPreferences-backed store. */
  fun sessions(c: Context): FocusSessions =
    FocusSessions(object : Clock { override fun nowMillis() = System.currentTimeMillis() }, PrefsSessionStore(c))

  /** The current session and unsent outcomes, kept in the same SharedPreferences. */
  class PrefsSessionStore(private val c: Context) : SessionStore {
    override fun current() = prefs(c).getString("session", null)?.let { FocusSession.parse(it) }

    override fun setCurrent(session: FocusSession?) {
      prefs(c).edit().apply { if (session == null) remove("session") else putString("session", session.toLine()) }.apply()
    }

    override fun records(): List<SessionRecord> =
      (prefs(c).getString("session_records", "") ?: "").lines().mapNotNull { SessionRecord.parse(it) }

    @Synchronized
    override fun addRecord(record: SessionRecord) {
      val lines = records().map { it.toLine() } + record.toLine()
      prefs(c).edit().putString("session_records", lines.takeLast(200).joinToString("\n")).apply()
    }

    @Synchronized
    override fun removeRecords(count: Int) {
      prefs(c).edit().putString("session_records", records().map { it.toLine() }.drop(count).joinToString("\n")).apply()
    }
  }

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

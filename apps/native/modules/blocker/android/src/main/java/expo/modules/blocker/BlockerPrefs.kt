package expo.modules.blocker

import android.app.AppOpsManager
import android.content.Context
import android.os.Process
import android.provider.Settings
import app.screentimesaver.rules.BlockEvent
import app.screentimesaver.rules.BlockingStatus
import app.screentimesaver.rules.Blocklist
import app.screentimesaver.rules.CounterStore
import app.screentimesaver.rules.Counts
import app.screentimesaver.rules.Limit
import app.screentimesaver.rules.Gap
import app.screentimesaver.rules.Gaps
import app.screentimesaver.rules.PaymentMode
import app.screentimesaver.rules.PaymentStore
import app.screentimesaver.rules.FocusSession
import app.screentimesaver.rules.FocusSessions
import app.screentimesaver.rules.SessionRecord
import app.screentimesaver.rules.SessionStore
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.PassSettings
import app.screentimesaver.rules.PassStore
import app.screentimesaver.rules.Pause
import app.screentimesaver.rules.PausePeriod
import app.screentimesaver.rules.PauseStore
import app.screentimesaver.rules.HabitGate
import app.screentimesaver.rules.Schedule
import app.screentimesaver.rules.NudgeRecord
import app.screentimesaver.rules.NudgeSettings
import app.screentimesaver.rules.NudgeStore
import app.screentimesaver.rules.NudgeTrigger
import app.screentimesaver.rules.Nudges
import app.screentimesaver.rules.PendingNudge
import app.screentimesaver.rules.Wire
import app.screentimesaver.rules.WidgetSummary

/** SharedPreferences mirror shared by the Expo module (JS side) and the blocker foreground service. */
object BlockerPrefs {
  private const val FILE = "blocker"
  private const val MAX_EVENTS = 500
  private const val MAX_STAYS = 5000

  private fun prefs(c: Context): android.content.SharedPreferences {
    SystemClock.install(c) // every rules entry point reads prefs first, so the tamper-guarded clock is ready
    return c.getSharedPreferences(FILE, Context.MODE_PRIVATE)
  }

  fun saveBlocklist(c: Context, packages: List<String>) {
    prefs(c).edit().putStringSet("blocklist", Blocklist.of(packages).packages).apply()
  }

  fun loadBlocklist(c: Context): Blocklist =
    Blocklist.of(prefs(c).getStringSet("blocklist", emptySet()) ?: emptySet())

  /** Sites (domains incl. subdomains), mirrored from SQLite. [SiteVpnService] enforces them, with the Schedules and Habit gates that name a Site. */
  fun saveSites(c: Context, domains: List<String>) {
    prefs(c).edit().putStringSet("sites", domains.toSet()).apply()
  }

  fun loadSites(c: Context): Set<String> = prefs(c).getStringSet("sites", emptySet()) ?: emptySet()

  /** Apps the owner marked as never blocked (ticket #54); the app's SQLite is the source of truth. */
  fun saveExemptOwner(c: Context, packages: List<String>) {
    prefs(c).edit().putStringSet("exempt_owner", Blocklist.of(packages).packages).apply()
  }

  fun loadExemptOwner(c: Context): Set<String> =
    Blocklist.of(prefs(c).getStringSet("exempt_owner", emptySet()) ?: emptySet()).packages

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

  /** Habit gates mirrored by the app (Block packages resolved, cleared-until set when the Habit is done today), one per line. */
  fun saveHabitGates(c: Context, lines: List<String>) {
    prefs(c).edit().putString("habit_gates", lines.joinToString("\n")).apply()
  }

  fun loadHabitGates(c: Context): List<HabitGate> =
    (prefs(c).getString("habit_gates", "") ?: "").lines().mapNotNull { HabitGate.parse(it) }

  private val systemClock = SystemClock

  /** Payment mode (60 s pause of all blocking) over the SharedPreferences-backed store. */
  fun payment(c: Context): PaymentMode = PaymentMode(systemClock, PrefsPaymentStore(c))

  /**
   * The open Payment mode window, and finished ones written straight into the Unprotected gaps list
   * (same key and JSON as the app's GapStore, with kind "payment") so Insights shows them.
   */
  class PrefsPaymentStore(private val c: Context) : PaymentStore {
    override fun current(): Wire.PaymentState? =
      prefs(c).getString("payment", null)?.let { Wire.payment.parse(it) }

    override fun setCurrent(state: Wire.PaymentState?) {
      prefs(c).edit().apply {
        if (state == null) remove("payment") else putString("payment", Wire.payment.encode(state))
      }.apply()
    }

    override fun gaps(): List<Gap> = Gaps.parse(getItem(c, GAPS_KEY)).filter { it.kind == Gap.PAYMENT }

    @Synchronized
    override fun addGap(gap: Gap) {
      setItem(c, GAPS_KEY, Gaps.toJson(Gaps.merge(Gaps.parse(getItem(c, GAPS_KEY)), gap)))
    }

    // Gaps stay in the shared list for Insights; nothing is drained from it.
    override fun removeGaps(count: Int) {}
  }

  /** Pause mode rules over the SharedPreferences-backed store. */
  fun pause(c: Context): Pause = Pause(systemClock, PrefsPauseStore(c))

  /** The open Pause and unsent finished periods, as [Wire] lines. */
  class PrefsPauseStore(private val c: Context) : PauseStore {
    override fun current(): Pair<PausePeriod, Long?>? {
      val state = Wire.pause.parse(prefs(c).getString("pause", null) ?: return null) ?: return null
      return PausePeriod(state.startMillis, null) to state.untilMillis
    }

    override fun setCurrent(period: PausePeriod?, untilMillis: Long?) {
      prefs(c).edit().apply {
        if (period == null) remove("pause") else putString("pause", Wire.pause.encode(Wire.PauseState(period.startMillis, untilMillis)))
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

  /**
   * Nudge thresholds and toggle, mirrored by Settings (#31) as nudge_enabled, nudge_continuous_min
   * and nudge_opens_hour; defaults are 10 minutes continuous and 6 opens in an hour.
   */
  fun nudgeSettings(c: Context): NudgeSettings {
    val d = NudgeSettings()
    return NudgeSettings(
      prefs(c).getBoolean("nudge_enabled", d.enabled),
      prefs(c).getInt("nudge_continuous_min", d.continuousMinutes),
      prefs(c).getInt("nudge_opens_hour", d.opensPerHour),
    )
  }

  fun setNudgeSettings(c: Context, s: NudgeSettings) {
    prefs(c).edit()
      .putBoolean("nudge_enabled", s.enabled)
      .putInt("nudge_continuous_min", s.continuousMinutes)
      .putInt("nudge_opens_hour", s.opensPerHour)
      .apply()
  }

  /** Pass length, daily cap and countdown mirrored by Settings (#31); defaults 5 min / 3 / 10 s, always clamped. */
  fun passSettings(c: Context): PassSettings {
    val d = PassSettings()
    return PassSettings(
      prefs(c).getInt("pass_minutes", d.passMinutes),
      prefs(c).getInt("pass_daily_cap", d.dailyCap),
      prefs(c).getInt("countdown_seconds", d.countdownSeconds),
    ).sanitized()
  }

  fun setPassSettings(c: Context, s: PassSettings) {
    val v = s.sanitized()
    prefs(c).edit()
      .putInt("pass_minutes", v.passMinutes)
      .putInt("pass_daily_cap", v.dailyCap)
      .putInt("countdown_seconds", v.countdownSeconds)
      .apply()
  }

  /** Nudge rules over the SharedPreferences-backed store, read with the current settings. */
  fun nudges(c: Context): Nudges = Nudges(systemClock, PrefsNudgeStore(c), nudgeSettings(c))

  class PrefsNudgeStore(private val c: Context) : NudgeStore {
    private fun longs(key: String) =
      (prefs(c).getString(key, "") ?: "").split(',').mapNotNull { it.toLongOrNull() }

    override fun opens(pkg: String) = longs("nudge_opens_$pkg")

    @Synchronized
    override fun addOpen(pkg: String, atMillis: Long) {
      prefs(c).edit().putString("nudge_opens_$pkg", (opens(pkg) + atMillis).takeLast(30).joinToString(",")).apply()
    }

    override fun shown(): List<Pair<String, Long>> =
      (prefs(c).getString("nudge_shown", "") ?: "").lines().mapNotNull {
        val p = it.split(' ')
        if (p.size != 2) null else p[1].toLongOrNull()?.let { t -> p[0] to t }
      }

    @Synchronized
    override fun addShown(pkg: String, atMillis: Long) {
      val lines = shown().map { "${it.first} ${it.second}" } + "$pkg $atMillis"
      prefs(c).edit().putString("nudge_shown", lines.takeLast(100).joinToString("\n")).apply()
    }

    override fun bonuses() = longs("nudge_bonus")

    @Synchronized
    override fun addBonus(atMillis: Long) {
      prefs(c).edit().putString("nudge_bonus", (bonuses() + atMillis).takeLast(30).joinToString(",")).apply()
    }

    override fun pending(): PendingNudge? {
      val p = (prefs(c).getString("nudge_pending", null) ?: return null).split(' ')
      if (p.size != 3) return null
      return PendingNudge(
        p[0], p[1].toLongOrNull() ?: return null,
        NudgeTrigger.entries.firstOrNull { it.name == p[2] } ?: return null,
      )
    }

    override fun setPending(p: PendingNudge?) {
      prefs(c).edit().apply {
        if (p == null) remove("nudge_pending") else putString("nudge_pending", "${p.pkg} ${p.atMillis} ${p.trigger}")
      }.apply()
    }

    override fun blockedUntil(pkg: String): Long? = prefs(c).getLong("nudge_block_$pkg", -1L).takeIf { it >= 0 }

    override fun setBlockedUntil(pkg: String, untilMillis: Long) {
      prefs(c).edit().putLong("nudge_block_$pkg", untilMillis).apply()
    }

    override fun records(): List<NudgeRecord> =
      (prefs(c).getString("nudge_records", "") ?: "").lines().mapNotNull { NudgeRecord.parse(it) }

    @Synchronized
    override fun addRecord(record: NudgeRecord) {
      val lines = records().map { it.toLine() } + record.toLine()
      prefs(c).edit().putString("nudge_records", lines.takeLast(200).joinToString("\n")).apply()
    }

    @Synchronized
    override fun removeRecords(count: Int) {
      prefs(c).edit().putString("nudge_records", records().map { it.toLine() }.drop(count).joinToString("\n")).apply()
    }
  }

  /** Current Streak, mirrored by the app for the block screen (ticket #27 writes it). */
  fun streak(c: Context): Int = prefs(c).getInt("streak", 0)
  fun setStreak(c: Context, n: Int) { prefs(c).edit().putInt("streak", n).apply() }

  /** The home screen widget's summary as a [Wire.widget] line; empty until the app has mirrored one. */
  fun loadWidgetSummary(c: Context): WidgetSummary =
    prefs(c).getString("widget_summary", null)?.let { Wire.widget.parse(it) } ?: WidgetSummary.EMPTY

  /** Stores a mirrored summary line (ignored if malformed) and redraws the widget. */
  fun saveWidgetSummary(c: Context, line: String) {
    val parsed = Wire.widget.parse(line) ?: return
    prefs(c).edit().putString("widget_summary", Wire.widget.encode(parsed)).apply()
    StillquestWidget.refresh(c)
  }

  /** The "Next up" widget text mirrored by the app: label, streak and the local day it is for. */
  fun saveNextUp(c: Context, label: String, streak: Int, day: String) {
    prefs(c).edit().putString("next_up_label", label).putInt("next_up_streak", streak.coerceAtLeast(0))
      .putString("next_up_day", day).apply()
    StillquestWidget.refresh(c)
  }

  fun nextUpLabel(c: Context): String? = prefs(c).getString("next_up_label", null)
  fun nextUpStreak(c: Context): Int = prefs(c).getInt("next_up_streak", 0)
  fun nextUpDay(c: Context): String? = prefs(c).getString("next_up_day", null)

  /** A Stay ended in the service: move today's time on without the app, then redraw. */
  @Synchronized
  fun addStayToWidget(c: Context, startMillis: Long, endMillis: Long) {
    val offset = java.util.TimeZone.getDefault().getOffset(endMillis).toLong()
    val next = loadWidgetSummary(c).withStay(startMillis, endMillis, offset)
    prefs(c).edit().putString("widget_summary", Wire.widget.encode(next)).apply()
    StillquestWidget.refresh(c)
  }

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

  /** Stays as [Wire.stay] lines, oldest first; the app rolls them into daily totals. */
  @Synchronized
  fun recordStay(c: Context, pkg: String, startMillis: Long, endMillis: Long) {
    if (endMillis <= startMillis) return
    val lines = stays(c) + Wire.stay.encode(Wire.Stay(pkg, startMillis, endMillis))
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
    FocusSessions(SystemClock, PrefsSessionStore(c))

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

  fun isOverlayGranted(c: Context): Boolean = Settings.canDrawOverlays(c)

  /** Whether blocking works now (both permissions and the foreground service running), or the one fix. */
  fun status(c: Context): BlockingStatus =
    BlockingStatus.of(isUsageAccessGranted(c), isOverlayGranted(c), BlockerService.instance != null, siteVpnOk(c))

  /** The app-blocking service only (permissions and service); the VPN has its own Heartbeat and gap. */
  fun isServiceEnabled(c: Context): Boolean =
    BlockingStatus.of(isUsageAccessGranted(c), isOverlayGranted(c), BlockerService.instance != null) == BlockingStatus.On

  /** The owner turned Site blocking on and has not turned it off. */
  fun siteBlockingWanted(c: Context): Boolean = getItem(c, SiteVpnService.PREF_ENABLED) == "1"

  fun siteVpnOk(c: Context): Boolean = !siteBlockingWanted(c) || SiteVpnService.instanceRunning

  /** Epoch millis of the VPN's last Heartbeat, or null if it never ran. */
  fun lastVpnHeartbeat(c: Context): Long? =
    beatPrefs(c).getLong("vpn_heartbeat", -1L).takeIf { it >= 0 }

  fun writeVpnHeartbeat(c: Context, nowMillis: Long = System.currentTimeMillis()) {
    beatPrefs(c).edit().putLong("vpn_heartbeat", nowMillis).apply()
  }

  /** The VPN stopped without the owner asking: an Unprotected gap starts at its last Heartbeat. */
  @Synchronized
  fun recordVpnGap(c: Context, now: Long = System.currentTimeMillis()) {
    val start = lastVpnHeartbeat(c) ?: return
    setItem(c, GAPS_KEY, Gaps.toJson(Gaps.merge(Gaps.parse(getItem(c, GAPS_KEY)), app.screentimesaver.rules.Gap(start, now))))
  }

  /** Own small file: a beat every 30 s must not rewrite the large stays/events file each time. */
  private fun beatPrefs(c: Context) = c.getSharedPreferences("blocker_beat", Context.MODE_PRIVATE)

  fun writeHeartbeat(c: Context, nowMillis: Long = System.currentTimeMillis()) {
    beatPrefs(c).edit().putLong("heartbeat", nowMillis).apply()
  }

  /** Epoch millis of the service's last Heartbeat, or null if it never ran. */
  fun lastHeartbeat(c: Context): Long? =
    beatPrefs(c).getLong("heartbeat", prefs(c).getLong("heartbeat", -1L)).takeIf { it >= 0 }

  /**
   * Records an Unprotected gap when the Heartbeat is stale as the service comes back (or at boot), so an
   * outage the app never saw is still listed. Same key and JSON as the app's GapStore (lib/health-runtime.ts).
   */
  @Synchronized
  fun recordGapIfStale(c: Context, now: Long = System.currentTimeMillis()) {
    val gap = Gaps.detect(lastHeartbeat(c), now) ?: return
    setItem(c, GAPS_KEY, Gaps.toJson(Gaps.merge(Gaps.parse(getItem(c, GAPS_KEY)), gap)))
  }

  /** An Unprotected gap from a device clock change (see [SystemClock]); same key and JSON as the heartbeat gaps. */
  @Synchronized
  fun recordGap(c: Context, gap: app.screentimesaver.rules.Gap) {
    setItem(c, GAPS_KEY, Gaps.toJson(Gaps.merge(Gaps.parse(getItem(c, GAPS_KEY)), gap)))
  }

  private const val GAPS_KEY = "unprotected_gaps"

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

package expo.modules.blocker

import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.content.ContextCompat
import android.net.Uri
import app.screentimesaver.rules.BlockLinks
import app.screentimesaver.rules.BlockingStatus
import app.screentimesaver.rules.Decision
import app.screentimesaver.rules.ForegroundChange
import app.screentimesaver.rules.ForegroundResolver
import app.screentimesaver.rules.ForegroundTracker
import app.screentimesaver.rules.Outcome
import app.screentimesaver.rules.RulesEngine
import app.screentimesaver.rules.Schedules
import app.screentimesaver.rules.StreakSource
import app.screentimesaver.rules.UsageEvent

/**
 * Foreground service (type specialUse). Polls UsageStats for the app in front while the screen is on,
 * asks the rules engine whether to block it, and draws the block screen over other apps. The
 * pure pieces are [ForegroundResolver] (events to current app), [ForegroundTracker] (Stays) and
 * [RulesEngine]; this class only wires them to Android: [BlockScreen] / [EmergencyExitScreen] on the
 * [OverlayHost], [NudgeController], [UsageRecorder] and [RuleTimers].
 */
class BlockerService : Service(), BlockScreenActions {
  private val fg by lazy { ForegroundTracker(packageName) }
  private val resolver = ForegroundResolver()
  private val engine by lazy {
    RulesEngine(SystemClock, BlockerPrefs.Passes(this), BlockerPrefs.Counters(this), StreakSource { BlockerPrefs.streak(this) }, { BlockerPrefs.passSettings(this) })
  }
  private val host by lazy { OverlayHost(this) }
  private val timers by lazy { RuleTimers(this) }
  private val recorder by lazy { UsageRecorder(this, engine) }
  private val nudges by lazy { NudgeController(this, fg, host) }
  private val blockScreen by lazy { BlockScreen(this, host, { engine.currentSettings() }, this) }
  private val emergencyExit by lazy {
    EmergencyExitScreen(this, host) { host.remove(); fg.current?.let { reevaluate(it) } }
  }
  private val rulesWake = Runnable { onSessionChanged() }
  private val pollHandler = Handler(Looper.getMainLooper())

  /** True between start and teardown; every timer callback checks it so none touches a dead service. */
  @Volatile private var connected = false
  private var receiverRegistered = false
  /** The app the last poll saw in front (null: none), so each switch is handled once. */
  private var lastHandled: String? = null

  private val poll = object : Runnable {
    override fun run() {
      if (!connected) return
      pollOnce()
      if (connected) pollHandler.postDelayed(this, POLL_MS)
    }
  }

  // A Stay ends when another app comes forward or the screen turns off; polling sleeps with the screen.
  private val screenState = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action == Intent.ACTION_SCREEN_OFF) {
        pollHandler.removeCallbacks(poll)
        closeStay()
        lastHandled = null
      } else if (connected) {
        startPolling()
      }
    }
  }

  private fun startPolling() {
    pollHandler.removeCallbacks(poll)
    pollHandler.post(poll)
  }

  private fun closeStay() {
    val pkg = fg.current ?: return
    if (fg.stayStart > 0) recorder.stayEnded(pkg, fg.stayStart, System.currentTimeMillis())
    fg.clear()
    timers.clearLimit()
    nudges.left(pkg)
  }

  /** The Focus Session started, ended or ran out: re-time the end check and re-evaluate the app in front. */
  fun onSessionChanged() {
    timers.post {
      if (!connected) return@post
      timers.wakeAtNextRuleChange(rulesWake)
      // Payment mode starting or ending changes the status text and its action.
      if (BlockerPrefs.status(this) == BlockingStatus.On) BlockingOffNotifier.refresh(this)
      host.remove()
      fg.current?.let { reevaluate(it) }
    }
  }

  /** The Blocklist, Limits or Schedules were mirrored: the app already in front gets evaluated against them now. */
  fun onRulesChanged() {
    // Not on the block screen's handler: removing the block screen must not cancel this.
    timers.post { if (connected) fg.onRulesChanged()?.let { if (!host.isUp) reevaluate(it) } }
  }

  /** Block for 30 min was accepted on a Nudge: re-evaluate so the block screen goes up now. */
  fun onNudgeBlock(pkg: String) {
    host.post { if (connected && fg.current == pkg) reevaluate(pkg) }
  }

  /** Payment mode: drops the block screen and pauses all blocking for 60 s; it lifts itself (see [RuleTimers]). */
  override fun startPaymentMode() {
    timers.post {
      if (!connected) return@post
      if (BlockerPrefs.payment(this).start()) BlockerLog.i(this, "payment_mode_started")
      onSessionChanged()
    }
  }

  /** The app in front as last seen by the poll (null: none). The Site VPN compares a request's owner with it. */
  fun foregroundPackage(): String? = fg.current

  /**
   * The app in front asked for a blocked Site (the VPN already failed the request): raise the block screen
   * over it. A browser fires many requests for one page, so nothing happens while a screen is already up.
   */
  fun onSiteBlocked(d: Decision.Block) {
    host.post { if (connected && !host.isUp) blockScreen.show(d) }
  }

  private fun isSite(key: String) = key in BlockerPrefs.loadSites(this)

  /** Shows the Beast Mode emergency exit; false when no Beast Mode session is running. */
  fun showEmergencyExit(): Boolean = emergencyExit.show()

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Must go foreground within seconds of startForegroundService, whatever happens next.
    val status = BlockerPrefs.status(this)
    val off = missingPermission(status)
    val notification = if (off != null) BlockingOffNotifier.buildOff(this, off.fix) else BlockingOffNotifier.buildOn(this)
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(BlockingOffNotifier.ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(BlockingOffNotifier.ID, notification)
    }
    if (off != null) {
      // A permission is missing: keep the one-tap "off" notification and stop.
      stopForeground(STOP_FOREGROUND_DETACH)
      stopSelf()
      return START_NOT_STICKY
    }
    if (!connected) begin()
    if (intent?.action == ACTION_PAYMENT) startPaymentMode()
    return START_STICKY
  }

  private fun begin() {
    instance = this
    connected = true
    // Back after an outage the app never saw: record the gap before the first beat overwrites the evidence.
    BlockerPrefs.recordGapIfStale(this)
    onSessionChanged()
    if (!receiverRegistered) {
      registerReceiver(screenState, IntentFilter().apply {
        addAction(Intent.ACTION_SCREEN_OFF)
        addAction(Intent.ACTION_SCREEN_ON)
      })
      receiverRegistered = true
    }
    timers.startHeartbeat()
    if ((getSystemService(POWER_SERVICE) as PowerManager).isInteractive) startPolling()
  }

  /** Stops everything this service started: timers, polling, block screen, receiver. Safe to call twice. */
  private fun teardown() {
    connected = false
    pollHandler.removeCallbacksAndMessages(null)
    timers.cancelAll()
    nudges.cancelTimers()
    host.remove()
    if (receiverRegistered) {
      runCatching { unregisterReceiver(screenState) }
      receiverRegistered = false
    }
    instance = null
  }

  private fun pollOnce() {
    // A revoked permission turns blocking off for good until the owner restores it.
    val status = BlockerPrefs.status(this)
    if (missingPermission(status) != null) {
      stopForeground(STOP_FOREGROUND_DETACH)
      stopSelf()
      return
    }
    val now = System.currentTimeMillis()
    resolver.feed(readEvents(resolver.queryFrom(now), now))
    val cur = resolver.current
    val previous = lastHandled
    lastHandled = cur
    if (cur == null || cur == previous) return
    // The keyboard opening over the emergency-exit phrase field is not the user switching apps.
    when (val change = fg.onWindowChange(cur, host.isUp, ::isKeyboard)) {
      ForegroundChange.Ignore -> {}
      // Our own app is in front: forget the previous app so a session starting here does not block it.
      ForegroundChange.OwnApp -> closeStay()
      is ForegroundChange.Switch -> {
        closeStay()
        fg.begin(change.pkg, now)
        recorder.opened(change.pkg)
        host.remove()
        reevaluate(change.pkg)
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun readEvents(from: Long, to: Long): List<UsageEvent> {
    val usm = getSystemService(USAGE_STATS_SERVICE) as UsageStatsManager
    val raw = runCatching { usm.queryEvents(from, to) }.getOrNull() ?: return emptyList()
    val out = ArrayList<UsageEvent>()
    val e = UsageEvents.Event()
    while (raw.hasNextEvent()) {
      raw.getNextEvent(e)
      val kind = when (e.eventType) {
        UsageEvents.Event.MOVE_TO_FOREGROUND -> UsageEvent.Kind.FOREGROUND
        UsageEvents.Event.MOVE_TO_BACKGROUND -> UsageEvent.Kind.BACKGROUND
        else -> continue
      }
      out.add(UsageEvent(e.timeStamp, e.packageName, kind))
    }
    return out
  }

  private fun isKeyboard(pkg: String): Boolean =
    runCatching {
      (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager)
        .enabledInputMethodList.any { it.packageName == pkg }
    }.getOrDefault(false)

  /** Whether [pkg] is blocked now is the rules engine's call alone, exempt apps (#54) and Payment mode (#55) included. */
  private fun reevaluate(pkg: String) {
    val exempt = ExemptResolver.exempt(this)
    val limits = BlockerPrefs.loadLimits(this)
    val start = if (fg.current == pkg && fg.stayStart > 0) fg.stayStart else null
    when (val d = engine.onForegroundApp(
      pkg, BlockerPrefs.loadBlocklist(this), BlockerPrefs.mode(this), limits, start,
      BlockerPrefs.loadSchedules(this), BlockerPrefs.pause(this).isPaused(),
      BlockerPrefs.nudges(this).blockedUntil(pkg),
      exempt = exempt,
      paymentMode = BlockerPrefs.payment(this).isActive(),
      gates = BlockerPrefs.loadHabitGates(this),
    )) {
      is Decision.Block -> blockScreen.show(d)
      Decision.Allow -> if (start != null) {
        // An exempt app is never nudged about, and has no Limit timer (msUntilLimit drops it).
        if (pkg !in exempt) nudges.arm(pkg)
        engine.msUntilLimit(pkg, limits, start, exempt)?.let { ms ->
          timers.limitIn(ms) { if (connected && fg.current == pkg) reevaluate(pkg) }
        }
      }
    }
  }

  override fun continueWith(pkg: String, reason: String, note: String?) {
    val pass = engine.grantPass(pkg, Schedules.stronger(BlockerPrefs.mode(this), Schedules.modeFor(SystemClock, BlockerPrefs.loadSchedules(this), pkg)), reason) ?: return
    val event = recorder.outcome(pkg, Outcome.CONTINUED, reason, note)
    BlockerLog.i(this, "outcome_recorded ${event.toLine()} pass_until=${pass.expiresAtMillis}")
    host.remove()
    // Sites have no Stays, so no Nudges; the Pass simply ends and the next request is blocked again.
    if (!isSite(pkg)) nudges.arm(pkg)
    // The block screen returns when the Pass ends, if the app is still in front. A Site is not the foreground
    // package (the browser is), so there is nothing to re-evaluate: its next DNS lookup after expiry is blocked
    // and raises the screen then. Pages already loaded, open connections and cached lookups keep working
    // until they need a new lookup (SPEC-v5, device checklist T3).
    timers.passExpires(pkg, pass.expiresAtMillis) {
      // The intent note returns as a notification when the Pass ends (nothing leaves the device).
      IntentNotifier.show(this, pkg, event.note)
      if (connected && !isSite(pkg) && fg.current == pkg) reevaluate(pkg)
    }
  }

  override fun goBack(pkg: String) {
    val event = recorder.outcome(pkg, Outcome.WENT_BACK)
    BlockerLog.i(this, "outcome_recorded ${event.toLine()}")
    host.remove()
    closeStay()
    // Allowed from the background because the app holds the overlay permission.
    startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  override fun logUrge(pkg: String) = openInApp(pkg, if (isSite(pkg)) BlockLinks.urgeSite(pkg) else BlockLinks.urge(pkg))

  override fun doStarterVersion(pkg: String) = openInApp(pkg, BlockLinks.STARTER)

  /** Leaves the blocked app (counts as going back) and opens a route of this app; no new permission. */
  private fun openInApp(pkg: String, link: String) {
    val event = recorder.outcome(pkg, Outcome.WENT_BACK)
    BlockerLog.i(this, "outcome_recorded ${event.toLine()}")
    host.remove()
    closeStay()
    // Release builds ship no deep-link intent filters (see plugins/with-release-hardening.js), so address
    // the launcher activity directly: an explicit component needs no filter, and the link stays private.
    val target = packageManager.getLaunchIntentForPackage(packageName)?.component
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (target != null) open.setComponent(target) else open.setPackage(packageName)
    try {
      startActivity(open)
    } catch (e: Exception) {
      // Never let a failed link take the blocking service down with it.
      BlockerLog.i(this, "open_in_app_failed ${e.javaClass.simpleName}")
    }
  }

  override fun emergencyExit() {
    showEmergencyExit()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onDestroy() {
    val wasRunning = connected
    if (wasRunning) {
      closeStay()
      BlockerPrefs.writeHeartbeat(this) // last known-good moment on a graceful stop
    }
    teardown()
    super.onDestroy()
    if (wasRunning) {
      // Stopped mid-session (or killed by the system): keep a one-tap way back, loudly during a session.
      BlockingOffNotifier.refresh(this)
      if (BlockerPrefs.sessions(this).shouldAlertServiceDisabled()) BlockingOffNotifier.showSessionAlert(this)
    }
  }

  companion object {
    @Volatile var instance: BlockerService? = null
    /** Intent action from the status notification that starts Payment mode. */
    const val ACTION_PAYMENT = "app.stillquest.action.PAYMENT_MODE"
    private const val POLL_MS = 500L

    /**
     * Off because Usage access or Display over other apps is missing; null otherwise. The Site VPN being off
     * (Fix.SITE_VPN) also "needs permission" but must not stop app blocking, so it is excluded here.
     */
    fun missingPermission(s: BlockingStatus): BlockingStatus.Off? =
      (s as? BlockingStatus.Off)?.takeIf { it.fix == BlockingStatus.Fix.USAGE_ACCESS || it.fix == BlockingStatus.Fix.OVERLAY }

    fun startIntent(c: Context): Intent = Intent(c, BlockerService::class.java)

    /** Starts the service when both permissions are granted and it is not already running. */
    fun start(c: Context) {
      if (instance != null) return
      if (missingPermission(BlockerPrefs.status(c)) != null) return
      runCatching { ContextCompat.startForegroundService(c, startIntent(c)) }
    }
  }
}

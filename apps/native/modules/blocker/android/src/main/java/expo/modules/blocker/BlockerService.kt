package expo.modules.blocker

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.view.accessibility.AccessibilityEvent
import app.screentimesaver.rules.Decision
import app.screentimesaver.rules.ForegroundChange
import app.screentimesaver.rules.ForegroundTracker
import app.screentimesaver.rules.Outcome
import app.screentimesaver.rules.RulesEngine
import app.screentimesaver.rules.Schedules
import app.screentimesaver.rules.StreakSource

/**
 * Reads only which app is in front (window-state events; content retrieval is off in the service
 * config) and asks the rules engine whether to block it. The entry point only wires the pieces:
 * [ForegroundTracker] (which app), [BlockScreen] / [EmergencyExitScreen] on the [OverlayHost],
 * [NudgeController], [UsageRecorder] and [RuleTimers].
 */
class BlockerService : AccessibilityService(), BlockScreenActions {
  private val fg by lazy { ForegroundTracker(packageName) }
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

  /** True between onServiceConnected and onUnbind; every timer callback checks it so none touches a dead service. */
  @Volatile private var connected = false
  private var receiverRegistered = false

  // A Stay ends when another app comes forward or the screen turns off.
  private val screenOff = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      closeStay()
    }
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
      host.remove()
      fg.current?.let { reevaluate(it) }
    }
  }

  /** The Blocklist, Limits or Schedules were mirrored: the app already in front gets evaluated against them now. */
  fun onRulesChanged() {
    // Not on the overlay's handler: taking an overlay down must not cancel this.
    timers.post { if (connected) fg.onRulesChanged()?.let { if (!host.isUp) reevaluate(it) } }
  }

  /** Block for 30 min was accepted on a Nudge: re-evaluate so the block screen goes up now. */
  fun onNudgeBlock(pkg: String) {
    host.post { if (connected && fg.current == pkg) reevaluate(pkg) }
  }

  /** Shows the Beast Mode emergency exit; false when no Beast Mode session is running. */
  fun showEmergencyExit(): Boolean = emergencyExit.show()

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    connected = true
    BlockingOffNotifier.cancel(this)
    // Back after an outage the app never saw: record the gap before the first beat overwrites the evidence.
    BlockerPrefs.recordGapIfStale(this)
    onSessionChanged()
    if (!receiverRegistered) {
      registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
      receiverRegistered = true
    }
    timers.startHeartbeat()
  }

  /** Stops everything this service started: timers, overlay, receiver. Safe to call twice. */
  private fun teardown() {
    connected = false
    timers.cancelAll()
    nudges.cancelTimers()
    host.remove()
    if (receiverRegistered) {
      runCatching { unregisterReceiver(screenOff) }
      receiverRegistered = false
    }
    instance = null
  }

  override fun onUnbind(intent: Intent?): Boolean {
    closeStay()
    teardown()
    BlockerPrefs.writeHeartbeat(this) // last known-good moment on a graceful stop
    // Switched off mid-session: Android cannot lock the setting, so alert loudly instead.
    if (BlockerPrefs.sessions(this).shouldAlertServiceDisabled()) BlockingOffNotifier.showSessionAlert(this)
    return super.onUnbind(intent)
  }

  override fun onAccessibilityEvent(e: AccessibilityEvent) {
    if (!connected) return
    if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = e.packageName?.toString() ?: return
    // The keyboard opening over the emergency-exit phrase field is not the user switching apps.
    when (val change = fg.onWindowChange(pkg, host.isUp, ::isKeyboard)) {
      ForegroundChange.Ignore -> {}
      // Our own app is in front: forget the previous app so a session starting here does not block it.
      ForegroundChange.OwnApp -> closeStay()
      is ForegroundChange.Switch -> {
        closeStay()
        fg.begin(change.pkg, System.currentTimeMillis())
        recorder.opened(change.pkg)
        host.remove()
        reevaluate(change.pkg)
      }
    }
  }

  private fun isKeyboard(pkg: String): Boolean =
    runCatching {
      (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager)
        .enabledInputMethodList.any { it.packageName == pkg }
    }.getOrDefault(false)

  private fun reevaluate(pkg: String) {
    val limits = BlockerPrefs.loadLimits(this)
    val start = if (fg.current == pkg && fg.stayStart > 0) fg.stayStart else null
    when (val d = engine.onForegroundApp(
      pkg, BlockerPrefs.loadBlocklist(this), BlockerPrefs.mode(this), limits, start,
      BlockerPrefs.loadSchedules(this), BlockerPrefs.pause(this).isPaused(),
      BlockerPrefs.nudges(this).blockedUntil(pkg),
    )) {
      is Decision.Block -> blockScreen.show(d)
      Decision.Allow -> if (start != null) {
        nudges.arm(pkg)
        engine.msUntilLimit(pkg, limits, start)?.let { ms ->
          timers.limitIn(ms) { if (connected && fg.current == pkg) reevaluate(pkg) }
        }
      }
    }
  }

  override fun continueWith(pkg: String, reason: String) {
    val pass = engine.grantPass(pkg, Schedules.stronger(BlockerPrefs.mode(this), Schedules.modeFor(SystemClock, BlockerPrefs.loadSchedules(this), pkg)), reason) ?: return
    val event = recorder.outcome(pkg, Outcome.CONTINUED, reason)
    BlockerLog.i(this, "outcome_recorded ${event.toLine()} pass_until=${pass.expiresAtMillis}")
    host.remove()
    nudges.arm(pkg)
    // The block screen returns when the Pass ends, if the app is still in front.
    timers.passExpires(pkg, pass.expiresAtMillis) { if (connected && fg.current == pkg) reevaluate(pkg) }
  }

  override fun goBack(pkg: String) {
    val event = recorder.outcome(pkg, Outcome.WENT_BACK)
    BlockerLog.i(this, "outcome_recorded ${event.toLine()}")
    host.remove()
    closeStay()
    performGlobalAction(GLOBAL_ACTION_HOME)
  }

  override fun emergencyExit() {
    showEmergencyExit()
  }

  override fun onInterrupt() {}

  override fun onDestroy() {
    teardown()
    super.onDestroy()
  }

  companion object {
    @Volatile var instance: BlockerService? = null
  }
}

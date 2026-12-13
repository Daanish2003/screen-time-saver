package expo.modules.blocker

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import app.screentimesaver.rules.Clock
import app.screentimesaver.rules.Decision
import app.screentimesaver.rules.LimitOver
import app.screentimesaver.rules.OverKind
import app.screentimesaver.rules.StreakSource
import app.screentimesaver.rules.EmergencyExitGate
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.Outcome
import app.screentimesaver.rules.REASON_CHIPS
import app.screentimesaver.rules.RulesEngine
import app.screentimesaver.rules.Schedules

/**
 * Reads only which app is in front (window-state events; content retrieval is off in the
 * service config) and asks the rules engine whether to block it.
 */
class BlockerService : AccessibilityService() {
  // Block-screen timers (countdown, Pass expiry); the heartbeat uses its own handler below.
  private val uiHandler = Handler(Looper.getMainLooper())
  private val engine by lazy {
    RulesEngine(object : Clock {
      override fun nowMillis() = System.currentTimeMillis()
    }, BlockerPrefs.Passes(this), BlockerPrefs.Counters(this), StreakSource { BlockerPrefs.streak(this) }, { BlockerPrefs.passSettings(this) })
  }
  // Pass expiry timers. Separate from uiHandler because removeOverlay() clears that one, which used to
  // cancel the re-block timer the moment the overlay came down after Continue.
  private val passHandler = Handler(Looper.getMainLooper())
  // Fires when the app in front reaches a minutes Limit while it is being used.
  private val limitHandler = Handler(Looper.getMainLooper())
  // Fires when continuous use of a Blocklist app reaches the Nudge threshold.
  private val nudgeHandler = Handler(Looper.getMainLooper())
  private val passTimers = mutableMapOf<String, Runnable>()
  private var lastPkg: String? = null
  private var overlay: View? = null
  private var stayStart = 0L

  // A Stay ends when another app comes forward or the screen turns off.
  private val screenOff = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      closeStay()
      lastPkg = null
    }
  }

  private fun closeStay() {
    val p = lastPkg ?: return
    if (stayStart > 0) {
      val end = System.currentTimeMillis()
      BlockerPrefs.recordStay(this, p, stayStart, end)
      if (isTracked(p)) engine.recordStay(p, stayStart, end)
    }
    stayStart = 0
    limitHandler.removeCallbacksAndMessages(null)
    nudgeHandler.removeCallbacksAndMessages(null)
    // Leaving an app with a Nudge showing answers it.
    BlockerPrefs.nudges(this).onLeft(p)
    NudgeNotifier.cancel(this, p)
  }

  /** Counters are kept for Blocklist apps and apps with a Limit. */
  private fun isTracked(pkg: String) =
    pkg in BlockerPrefs.loadBlocklist(this) || BlockerPrefs.loadLimits(this).any { pkg in it.packages }

  private val handler = Handler(Looper.getMainLooper())
  private val beat = object : Runnable {
    override fun run() {
      BlockerPrefs.writeHeartbeat(this@BlockerService)
      handler.postDelayed(this, HEARTBEAT_MS)
    }
  }

  // Session timer and session-change reactions; kept apart from uiHandler because removeOverlay() clears that one.
  private val sessionHandler = Handler(Looper.getMainLooper())
  private val sessionEnd = Runnable { onSessionChanged() }
  private val rulesClock = object : Clock { override fun nowMillis() = System.currentTimeMillis() }

  /** The Focus Session started, ended or ran out: re-time the end check and re-evaluate the app in front. */
  fun onSessionChanged() {
    sessionHandler.post {
      sessionHandler.removeCallbacks(sessionEnd)
      // Wake at the next thing that changes the rules: session end, Schedule window edge, Pause lifting.
      val now = System.currentTimeMillis()
      val pause = BlockerPrefs.pause(this)
      val next = listOfNotNull(
        BlockerPrefs.sessions(this).active()?.endMillis,
        Schedules.nextChange(rulesClock, BlockerPrefs.loadSchedules(this)),
        if (pause.isPaused()) pause.untilMillis() else null,
        // Local midnight: Limits and Pass caps reset, so an app in front at 00:00 is re-evaluated.
        rulesClock.nextMidnight(now),
      ).minOrNull()
      if (next != null) sessionHandler.postDelayed(sessionEnd, maxOf(next - now, 0L) + 50)
      removeOverlay()
      lastPkg?.let { reevaluate(it) }
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    BlockingOffNotifier.cancel(this)
    // Back after an outage the app never saw: record the gap before the first beat overwrites the evidence.
    BlockerPrefs.recordGapIfStale(this)
    onSessionChanged()
    registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
    handler.removeCallbacks(beat)
    beat.run()
  }

  override fun onUnbind(intent: android.content.Intent?): Boolean {
    handler.removeCallbacks(beat)
    closeStay()
    runCatching { unregisterReceiver(screenOff) }
    BlockerPrefs.writeHeartbeat(this) // last known-good moment on a graceful stop
    instance = null
    sessionHandler.removeCallbacks(sessionEnd)
    // Switched off mid-session: Android cannot lock the setting, so alert loudly instead.
    if (BlockerPrefs.sessions(this).shouldAlertServiceDisabled()) BlockingOffNotifier.showSessionAlert(this)
    return super.onUnbind(intent)
  }

  override fun onAccessibilityEvent(e: AccessibilityEvent) {
    if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = e.packageName?.toString() ?: return
    if (pkg == packageName) {
      // Our own app is in front: forget the previous app so a session starting here does not block it.
      // (Our own overlay also reports as this package, so ignore events while it is up.)
      if (overlay == null && lastPkg != null) { closeStay(); lastPkg = null }
      return
    }
    if (pkg == lastPkg) return
    if (pkg == "com.android.systemui") return
    // The keyboard opening over the emergency-exit phrase field is not the user switching apps.
    if (isKeyboard(pkg)) return
    closeStay()
    lastPkg = pkg
    stayStart = System.currentTimeMillis()
    if (isTracked(pkg)) engine.recordOpen(pkg)
    if (pkg in BlockerPrefs.loadBlocklist(this)) BlockerPrefs.nudges(this).recordOpen(pkg)
    removeOverlay()
    reevaluate(pkg)
  }

  private fun isKeyboard(pkg: String): Boolean =
    runCatching {
      (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager)
        .enabledInputMethodList.any { it.packageName == pkg }
    }.getOrDefault(false)

  private fun showBlockScreen(d: Decision.Block) {
    val pkg = d.pkg
    val canContinue = d.canContinue
    removeOverlay()
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#1a0b0b"))
      setPadding(64, 64, 64, 64)
      addView(TextView(context).apply {
        text = if (d.timed) "Blocked for 30 min" else if (d.over != null) "Limit reached" else if (d.scheduled) "Scheduled block" else "This app is blocked"
        setTextColor(Color.WHITE)
        textSize = 24f
      })
      // Cost reframe: how far over, then the Streak, Passes used today and opens this week.
      d.over?.let { o ->
        addView(TextView(context).apply {
          text = overText(o)
          setTextColor(Color.parseColor("#ff8a80"))
          textSize = 20f
          contentDescription = "cost_over"
        })
      }
      listOf(
        "cost_streak" to "Streak: ${d.streak} day${if (d.streak == 1) "" else "s"}",
        "cost_passes" to "Passes used today: ${d.passesToday} of ${engine.currentSettings().dailyCap}",
        "cost_opens" to "Opens this week: ${d.opensThisWeek}",
      ).forEach { (desc, label) ->
        addView(TextView(context).apply {
          text = label
          setTextColor(Color.LTGRAY)
          textSize = 16f
          contentDescription = desc
        })
      }
    }
    val countdown = TextView(this).apply {
      setTextColor(Color.LTGRAY)
      textSize = 16f
      contentDescription = "countdown"
    }
    val chips = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    REASON_CHIPS.forEach { reason ->
      chips.addView(Button(this).apply {
        text = reason
        contentDescription = "chip_$reason"
        setOnClickListener { continueWith(pkg, reason) }
      })
    }
    if (canContinue) {
      root.addView(countdown)
      root.addView(chips)
    }
    if (d.mode == Mode.BEAST) {
      root.addView(TextView(this).apply {
        text = "Beast Mode: no early end"
        setTextColor(Color.LTGRAY)
      })
    }
    // Only a running Beast Mode session has an emergency exit; a Beast Schedule ends with its window.
    if (BlockerPrefs.sessions(this).active()?.mode == Mode.BEAST) {
      root.addView(Button(this).apply {
        text = "Emergency exit"
        contentDescription = "emergency_exit"
        setOnClickListener { showEmergencyExit() }
      })
    }
    root.addView(Button(this).apply {
      text = "Go back"
      contentDescription = "go_back"
      setOnClickListener { goBack(pkg) }
    })
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.OPAQUE,
    )
    (getSystemService(WINDOW_SERVICE) as WindowManager).addView(root, params)
    overlay = root
    // Timestamped by logcat; scripts/measure-block-latency.sh reads this line.
    Log.i(TAG, "block_shown pkg=$pkg canContinue=$canContinue")
    if (canContinue) {
      var left = engine.currentSettings().countdownSeconds
      val tick = object : Runnable {
        override fun run() {
          if (overlay !== root) return
          if (left > 0) {
            countdown.text = "Wait $left s to continue"
            left--
            uiHandler.postDelayed(this, 1000)
          } else {
            countdown.text = "Why are you opening it?"
            chips.visibility = View.VISIBLE
            Log.i(TAG, "chips_shown pkg=$pkg")
          }
        }
      }
      uiHandler.post(tick)
    }
  }

  /**
   * Beast Mode emergency exit as native views in the overlay: hold the button for 30 seconds,
   * then type the phrase. Returns false when no Beast Mode session is running.
   */
  fun showEmergencyExit(): Boolean {
    if (BlockerPrefs.sessions(this).active()?.mode != Mode.BEAST) return false
    uiHandler.post { buildEmergencyExit() }
    return true
  }

  private fun buildEmergencyExit() {
    removeOverlay()
    val gate = EmergencyExitGate(object : Clock {
      override fun nowMillis() = System.currentTimeMillis()
    })
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#1a0b0b"))
      setPadding(64, 64, 64, 64)
    }
    fun label(t: String, size: Float = 16f) = TextView(this).apply {
      text = t
      setTextColor(Color.WHITE)
      textSize = size
    }
    root.addView(label("Emergency exit", 24f))
    root.addView(label("Hold the button for 30 seconds, then type the phrase to leave Beast Mode."))
    val progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 1000 }
    val phrase = EditText(this).apply {
      hint = EmergencyExitGate.PHRASE
      setTextColor(Color.WHITE)
      setHintTextColor(Color.GRAY)
      contentDescription = "emergency_phrase"
      isEnabled = false
      setSingleLine()
    }
    val exit = Button(this).apply {
      text = "Exit Beast Mode"
      contentDescription = "emergency_confirm"
      isEnabled = false
    }
    val hold = Button(this).apply {
      text = "Hold for 30 seconds"
      contentDescription = "emergency_hold"
      setOnTouchListener { v, ev ->
        when (ev.actionMasked) {
          android.view.MotionEvent.ACTION_DOWN -> gate.pressDown()
          android.view.MotionEvent.ACTION_UP, android.view.MotionEvent.ACTION_CANCEL -> {
            gate.release()
            v.performClick()
          }
        }
        true
      }
    }
    phrase.addTextChangedListener(object : android.text.TextWatcher {
      override fun afterTextChanged(s: android.text.Editable?) { exit.isEnabled = gate.canExit(s?.toString().orEmpty()) }
      override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
      override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
    })
    exit.setOnClickListener {
      if (!gate.canExit(phrase.text.toString())) return@setOnClickListener
      if (BlockerPrefs.sessions(this).emergencyExit()) {
        Log.i(TAG, "emergency_exit_done")
        FocusCoordinator.sessionChanged(this)
      }
    }
    root.addView(hold)
    root.addView(progress)
    root.addView(phrase)
    root.addView(exit)
    root.addView(Button(this).apply {
      text = "Cancel"
      contentDescription = "emergency_cancel"
      setOnClickListener { removeOverlay(); lastPkg?.let { reevaluate(it) } }
    })
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.OPAQUE,
    ).apply { softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE }
    (getSystemService(WINDOW_SERVICE) as WindowManager).addView(root, params)
    overlay = root
    Log.i(TAG, "emergency_exit_shown")
    val tick = object : Runnable {
      override fun run() {
        if (overlay !== root) return
        progress.progress = (gate.progress() * 1000).toInt()
        if (gate.holdComplete() && !phrase.isEnabled) {
          phrase.isEnabled = true
          hold.text = "Held. Now type the phrase"
          Log.i(TAG, "emergency_hold_complete")
        }
        uiHandler.postDelayed(this, 100)
      }
    }
    uiHandler.post(tick)
  }

  private fun overText(o: LimitOver): String = when (o.kind) {
    OverKind.MINUTES ->
      if (o.amount == 0) "You've used your ${o.limit} min for today" else "${o.amount} min over your ${o.limit} min limit"
    OverKind.OPENS -> "${o.amount} open${if (o.amount == 1) "" else "s"} over your ${o.limit} opens a day"
    OverKind.PER_OPEN -> "${o.amount} min over your ${o.limit} min per open"
  }

  private fun continueWith(pkg: String, reason: String) {
    val pass = engine.grantPass(pkg, Schedules.stronger(BlockerPrefs.mode(this), Schedules.modeFor(rulesClock, BlockerPrefs.loadSchedules(this), pkg)), reason) ?: return
    val event = engine.recordOutcome(pkg, Outcome.CONTINUED, reason)
    BlockerPrefs.recordEvent(this, event)
    Log.i(TAG, "outcome_recorded ${event.toLine()} pass_until=${pass.expiresAtMillis}")
    removeOverlay()
    armNudge(pkg)
    // The block screen returns when the Pass ends, if the app is still in front.
    // One timer per app: a newer Pass for the same app replaces the older timer.
    passTimers.remove(pkg)?.let { passHandler.removeCallbacks(it) }
    val timer = Runnable {
      passTimers.remove(pkg)
      if (lastPkg == pkg) reevaluate(pkg)
    }
    passTimers[pkg] = timer
    passHandler.postDelayed(timer, maxOf(pass.expiresAtMillis - System.currentTimeMillis(), 0L) + 50)
  }

  private fun reevaluate(pkg: String) {
    val limits = BlockerPrefs.loadLimits(this)
    val start = if (lastPkg == pkg && stayStart > 0) stayStart else null
    when (val d = engine.onForegroundApp(
      pkg, BlockerPrefs.loadBlocklist(this), BlockerPrefs.mode(this), limits, start,
      BlockerPrefs.loadSchedules(this), BlockerPrefs.pause(this).isPaused(),
      BlockerPrefs.nudges(this).blockedUntil(pkg),
    )) {
      is Decision.Block -> showBlockScreen(d)
      Decision.Allow -> if (start != null) {
        armNudge(pkg)
        // Block mid-use when a minutes Limit runs out while the app stays in front.
        engine.msUntilLimit(pkg, limits, start)?.let { ms ->
          limitHandler.removeCallbacksAndMessages(null)
          limitHandler.postDelayed({ if (lastPkg == pkg) reevaluate(pkg) }, ms + 50)
        }
      }
    }
  }

  /** Nudges are silent during Focus, Beast Mode, Pause, and a Schedule that covers [pkg] (not any Schedule). */
  private fun nudgesSilenced(pkg: String): Boolean =
    BlockerPrefs.pause(this).isPaused() || BlockerPrefs.mode(this) != Mode.NORMAL ||
      Schedules.modeFor(rulesClock, BlockerPrefs.loadSchedules(this), pkg) != null

  /** Checks for habitual use of [pkg] now and again when continuous use reaches the threshold. */
  private fun armNudge(pkg: String) {
    nudgeHandler.removeCallbacksAndMessages(null)
    if (pkg !in BlockerPrefs.loadBlocklist(this) || overlay != null || lastPkg != pkg || stayStart <= 0) return
    fireNudge(pkg)
    BlockerPrefs.nudges(this).msUntilContinuous(stayStart)?.let { ms ->
      nudgeHandler.postDelayed({ if (lastPkg == pkg && overlay == null) fireNudge(pkg) }, ms + 50)
    }
  }

  private fun fireNudge(pkg: String) {
    val trigger = BlockerPrefs.nudges(this).maybeNudge(pkg, stayStart, nudgesSilenced(pkg)) ?: return
    Log.i(TAG, "nudge_shown pkg=$pkg trigger=$trigger")
    NudgeNotifier.show(this, pkg, trigger)
  }

  /** Block for 30 min was accepted on a Nudge: re-evaluate so the block screen goes up now. */
  fun onNudgeBlock(pkg: String) {
    uiHandler.post { if (lastPkg == pkg) reevaluate(pkg) }
  }

  private fun goBack(pkg: String) {
    val event = engine.recordOutcome(pkg, Outcome.WENT_BACK)
    BlockerPrefs.recordEvent(this, event)
    Log.i(TAG, "outcome_recorded ${event.toLine()}")
    removeOverlay()
    closeStay()
    lastPkg = null
    performGlobalAction(GLOBAL_ACTION_HOME)
  }

  private fun removeOverlay() {
    uiHandler.removeCallbacksAndMessages(null)
    val v = overlay ?: return
    runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(v) }
    overlay = null
  }

  override fun onInterrupt() {}

  override fun onDestroy() {
    removeOverlay()
    handler.removeCallbacks(beat)
    limitHandler.removeCallbacksAndMessages(null)
    nudgeHandler.removeCallbacksAndMessages(null)
    passHandler.removeCallbacksAndMessages(null)
    passTimers.clear()
    super.onDestroy()
  }

  companion object {
    @Volatile var instance: BlockerService? = null
    private const val TAG = "STSaverBlocker"
    private const val HEARTBEAT_MS = 30_000L
  }
}

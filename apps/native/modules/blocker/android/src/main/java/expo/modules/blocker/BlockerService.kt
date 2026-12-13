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
import android.widget.LinearLayout
import android.widget.TextView
import app.screentimesaver.rules.Clock
import app.screentimesaver.rules.Decision
import app.screentimesaver.rules.LimitOver
import app.screentimesaver.rules.OverKind
import app.screentimesaver.rules.StreakSource
import app.screentimesaver.rules.Outcome
import app.screentimesaver.rules.REASON_CHIPS
import app.screentimesaver.rules.RulesEngine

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
    }, BlockerPrefs.Passes(this), BlockerPrefs.Counters(this), StreakSource { BlockerPrefs.streak(this) })
  }
  // Fires when the app in front reaches a minutes Limit while it is being used.
  private val limitHandler = Handler(Looper.getMainLooper())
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

  override fun onServiceConnected() {
    super.onServiceConnected()
    BlockingOffNotifier.cancel(this)
    registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
    handler.removeCallbacks(beat)
    beat.run()
  }

  override fun onUnbind(intent: android.content.Intent?): Boolean {
    handler.removeCallbacks(beat)
    closeStay()
    runCatching { unregisterReceiver(screenOff) }
    BlockerPrefs.writeHeartbeat(this) // last known-good moment on a graceful stop
    return super.onUnbind(intent)
  }

  override fun onAccessibilityEvent(e: AccessibilityEvent) {
    if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = e.packageName?.toString() ?: return
    if (pkg == packageName || pkg == lastPkg) return
    if (pkg == "com.android.systemui") return
    closeStay()
    lastPkg = pkg
    stayStart = System.currentTimeMillis()
    if (isTracked(pkg)) engine.recordOpen(pkg)
    removeOverlay()
    reevaluate(pkg)
  }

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
        text = if (d.over != null) "Limit reached" else "This app is blocked"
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
        "cost_passes" to "Passes used today: ${d.passesToday} of ${RulesEngine.MAX_PASSES_PER_DAY}",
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
      var left = COUNTDOWN_SECONDS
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

  private fun overText(o: LimitOver): String = when (o.kind) {
    OverKind.MINUTES ->
      if (o.amount == 0) "You've used your ${o.limit} min for today" else "${o.amount} min over your ${o.limit} min limit"
    OverKind.OPENS -> "${o.amount} open${if (o.amount == 1) "" else "s"} over your ${o.limit} opens a day"
    OverKind.PER_OPEN -> "${o.amount} min over your ${o.limit} min per open"
  }

  private fun continueWith(pkg: String, reason: String) {
    val pass = engine.grantPass(pkg, BlockerPrefs.mode(this), reason) ?: return
    val event = engine.recordOutcome(pkg, Outcome.CONTINUED, reason)
    BlockerPrefs.recordEvent(this, event)
    Log.i(TAG, "outcome_recorded ${event.toLine()} pass_until=${pass.expiresAtMillis}")
    removeOverlay()
    // The block screen returns when the Pass ends, if the app is still in front.
    uiHandler.postDelayed({
      if (lastPkg == pkg) reevaluate(pkg)
    }, pass.expiresAtMillis - System.currentTimeMillis())
  }

  private fun reevaluate(pkg: String) {
    val limits = BlockerPrefs.loadLimits(this)
    val start = if (lastPkg == pkg && stayStart > 0) stayStart else null
    when (val d = engine.onForegroundApp(pkg, BlockerPrefs.loadBlocklist(this), BlockerPrefs.mode(this), limits, start)) {
      is Decision.Block -> showBlockScreen(d)
      Decision.Allow -> if (start != null) {
        // Block mid-use when a minutes Limit runs out while the app stays in front.
        engine.msUntilLimit(pkg, limits, start)?.let { ms ->
          limitHandler.removeCallbacksAndMessages(null)
          limitHandler.postDelayed({ if (lastPkg == pkg) reevaluate(pkg) }, ms + 50)
        }
      }
    }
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
    super.onDestroy()
  }

  private companion object {
    const val TAG = "STSaverBlocker"
    const val COUNTDOWN_SECONDS = 10
    const val HEARTBEAT_MS = 30_000L
  }
}

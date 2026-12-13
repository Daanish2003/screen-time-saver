package expo.modules.blocker

import android.accessibilityservice.AccessibilityService
import android.graphics.Color
import android.graphics.PixelFormat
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
import app.screentimesaver.rules.Outcome
import app.screentimesaver.rules.RulesEngine

/**
 * Reads only which app is in front (window-state events; content retrieval is off in the
 * service config) and asks the rules engine whether to block it.
 */
class BlockerService : AccessibilityService() {
  private val engine = RulesEngine(object : Clock {
    override fun nowMillis() = System.currentTimeMillis()
  })
  private var lastPkg: String? = null
  private var overlay: View? = null

  override fun onAccessibilityEvent(e: AccessibilityEvent) {
    if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = e.packageName?.toString() ?: return
    if (pkg == packageName || pkg == lastPkg) return
    lastPkg = pkg
    removeOverlay()
    when (val decision = engine.onForegroundApp(pkg, BlockerPrefs.loadBlocklist(this))) {
      is Decision.Block -> showBlockScreen(decision.pkg)
      Decision.Allow -> Unit
    }
  }

  private fun showBlockScreen(pkg: String) {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#1a0b0b"))
      setPadding(64, 64, 64, 64)
      addView(TextView(context).apply {
        text = "This app is blocked"
        setTextColor(Color.WHITE)
        textSize = 24f
      })
      addView(Button(context).apply {
        text = "Go back"
        contentDescription = "go_back"
        setOnClickListener { goBack(pkg) }
      })
    }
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
    Log.i(TAG, "block_shown pkg=$pkg")
  }

  private fun goBack(pkg: String) {
    val event = engine.recordOutcome(pkg, Outcome.WENT_BACK)
    BlockerPrefs.recordEvent(this, event)
    Log.i(TAG, "outcome_recorded ${event.toLine()}")
    removeOverlay()
    lastPkg = null
    performGlobalAction(GLOBAL_ACTION_HOME)
  }

  private fun removeOverlay() {
    val v = overlay ?: return
    runCatching { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(v) }
    overlay = null
  }

  override fun onInterrupt() {}

  override fun onDestroy() {
    removeOverlay()
    super.onDestroy()
  }

  private companion object {
    const val TAG = "STSaverBlocker"
  }
}

package expo.modules.blocker

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

// SPIKE (throwaway). Questions it answers on a real phone:
//  - does the service stay enabled / rebind after process death and reboot?
//  - how long between the blocked app appearing and our block UI showing?
//  - can we show a native overlay, and can we bring our React Native app (launchApp mode) to the front?
class BlockerService : AccessibilityService() {
  companion object {
    @Volatile var instance: BlockerService? = null
  }

  private val main = Handler(Looper.getMainLooper())
  private var lastPkg: String? = null
  private var overlay: View? = null

  override fun onServiceConnected() {
    instance = this
    BlockerPrefs.log(this, "service_connected")
  }

  override fun onUnbind(intent: Intent?): Boolean {
    instance = null
    BlockerPrefs.log(this, "service_unbound")
    return super.onUnbind(intent)
  }

  override fun onInterrupt() {}

  override fun onAccessibilityEvent(e: AccessibilityEvent) {
    if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = e.packageName?.toString() ?: return
    if (pkg == packageName || pkg == lastPkg) return
    lastPkg = pkg
    removeOverlay()

    val cfg = BlockerPrefs.load(this)
    if (pkg !in cfg.blocklist) {
      BlockerPrefs.log(this, "seen $pkg")
      return
    }
    if (BlockerPrefs.hasPass(this, pkg)) {
      BlockerPrefs.log(this, "pass_active $pkg")
      return
    }
    val lag = SystemClock.uptimeMillis() - e.eventTime
    BlockerPrefs.log(this, "BLOCK $pkg mode=${cfg.mode} event_delivery_lag_ms=$lag")
    when (cfg.mode) {
      "overlay" -> showOverlay(pkg, lag)
      "launchApp" -> launchApp(pkg, lag)
      else -> performGlobalAction(GLOBAL_ACTION_HOME)
    }
  }

  private fun launchApp(pkg: String, lag: Long) {
    try {
      val t0 = SystemClock.uptimeMillis()
      val i = Intent(Intent.ACTION_VIEW, Uri.parse("screen-time-saver://spike-block?pkg=$pkg"))
        .setPackage(packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      startActivity(i)
      BlockerPrefs.log(this, "launchApp_started start_activity_ms=${SystemClock.uptimeMillis() - t0} lag_ms=$lag")
    } catch (t: Throwable) {
      BlockerPrefs.log(this, "launchApp_FAILED ${t.javaClass.simpleName}: ${t.message}")
    }
  }

  private fun showOverlay(pkg: String, lag: Long) {
    try {
      val wm = getSystemService(WINDOW_SERVICE) as WindowManager
      val root = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setBackgroundColor(Color.parseColor("#1a0b0b"))
        setPadding(64, 64, 64, 64)
      }
      val title = TextView(this).apply { text = "BLOCKED: $pkg"; setTextColor(Color.WHITE); textSize = 22f }
      val timer = TextView(this).apply { setTextColor(Color.LTGRAY); textSize = 16f }
      val back = Button(this).apply {
        text = "Go back"
        setOnClickListener { removeOverlay(); performGlobalAction(GLOBAL_ACTION_HOME) }
      }
      val cont = Button(this).apply {
        isEnabled = false
        setOnClickListener { BlockerPrefs.grantPass(this@BlockerService, pkg, 5); BlockerPrefs.log(this@BlockerService, "pass_granted $pkg"); removeOverlay() }
      }
      root.addView(title); root.addView(timer); root.addView(back); root.addView(cont)
      var left = 10
      val tick = object : Runnable {
        override fun run() {
          if (left > 0) { timer.text = "Wait $left s"; cont.text = "Continue (locked)"; left--; main.postDelayed(this, 1000) }
          else { timer.text = "Ready"; cont.text = "Continue for 5 minutes"; cont.isEnabled = true }
        }
      }
      val lp = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.OPAQUE
      )
      val t0 = SystemClock.uptimeMillis()
      wm.addView(root, lp)
      overlay = root
      main.post(tick)
      BlockerPrefs.log(this, "overlay_shown add_view_ms=${SystemClock.uptimeMillis() - t0} lag_ms=$lag")
    } catch (t: Throwable) {
      BlockerPrefs.log(this, "overlay_FAILED ${t.javaClass.simpleName}: ${t.message}")
    }
  }

  private fun removeOverlay() {
    val v = overlay ?: return
    try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(v) } catch (_: Throwable) {}
    overlay = null
    main.removeCallbacksAndMessages(null)
  }

  override fun onDestroy() {
    removeOverlay()
    instance = null
    super.onDestroy()
  }
}

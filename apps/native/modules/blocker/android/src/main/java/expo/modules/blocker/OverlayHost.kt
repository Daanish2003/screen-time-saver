package expo.modules.blocker

import android.content.Context
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager

/**
 * The one full-screen overlay window (needs Display over other apps) and the main-thread handler that animates it (countdown
 * ticks, emergency-exit progress). Presenters build a view and hand it over; removing it also cancels
 * everything still posted for it.
 */
class OverlayHost(private val context: Context) {
  private val ui = Handler(Looper.getMainLooper())
  private var view: View? = null

  val isUp: Boolean get() = view != null

  /** True while [v] is the view on screen (a stale timer checks this before touching its widgets). */
  fun isCurrent(v: View): Boolean = view === v

  fun post(r: Runnable) { ui.post(r) }
  fun post(block: () -> Unit) { ui.post(block) }
  fun postDelayed(r: Runnable, delayMs: Long) { ui.postDelayed(r, delayMs) }

  /** Replaces whatever is up with [root]; [softInputResize] lets the keyboard resize it (phrase field). */
  fun show(root: View, softInputResize: Boolean = false) {
    remove()
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.OPAQUE,
    )
    if (softInputResize) params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    // A permission revoked in the meantime throws here; nothing should be left half-added.
    if (runCatching { windows().addView(root, params) }.isSuccess) view = root
  }

  fun remove() {
    ui.removeCallbacksAndMessages(null)
    val v = view ?: return
    runCatching { windows().removeView(v) }
    view = null
  }

  private fun windows() = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
}

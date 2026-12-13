package expo.modules.blocker

import android.content.Context
import android.os.Handler
import android.os.Looper
import app.screentimesaver.rules.ForegroundTracker
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.Schedules

/** Decides when to show a Nudge for the app in front, and takes it down when the owner leaves. */
class NudgeController(
  private val context: Context,
  private val fg: ForegroundTracker,
  private val host: OverlayHost,
) {
  private val handler = Handler(Looper.getMainLooper())

  /** Nudges are silent during Focus, Beast Mode, Pause, and a Schedule that covers [pkg] (not any Schedule). */
  private fun silenced(pkg: String): Boolean =
    BlockerPrefs.pause(context).isPaused() || BlockerPrefs.mode(context) != Mode.NORMAL ||
      Schedules.modeFor(SystemClock, BlockerPrefs.loadSchedules(context), pkg) != null

  /** Checks for habitual use of [pkg] now and again when continuous use reaches the threshold. */
  fun arm(pkg: String) {
    handler.removeCallbacksAndMessages(null)
    val stayStart = fg.stayStart
    if (pkg !in BlockerPrefs.loadBlocklist(context) || host.isUp || fg.current != pkg || stayStart <= 0) return
    fire(pkg)
    BlockerPrefs.nudges(context).msUntilContinuous(stayStart)?.let { ms ->
      handler.postDelayed({ if (fg.current == pkg && !host.isUp) fire(pkg) }, ms + 50)
    }
  }

  private fun fire(pkg: String) {
    val trigger = BlockerPrefs.nudges(context).maybeNudge(pkg, fg.stayStart, silenced(pkg)) ?: return
    BlockerLog.i(context, "nudge_shown pkg=$pkg trigger=$trigger")
    NudgeNotifier.show(context, pkg, trigger)
  }

  /** The owner left [pkg]: leaving an app with a Nudge showing answers it. */
  fun left(pkg: String) {
    handler.removeCallbacksAndMessages(null)
    BlockerPrefs.nudges(context).onLeft(pkg)
    NudgeNotifier.cancel(context, pkg)
  }

  fun cancelTimers() = handler.removeCallbacksAndMessages(null)
}

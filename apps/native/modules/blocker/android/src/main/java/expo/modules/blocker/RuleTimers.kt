package expo.modules.blocker

import android.content.Context
import android.os.Handler
import android.os.Looper
import app.screentimesaver.rules.HabitGates
import app.screentimesaver.rules.Schedules

/**
 * The service's wake-ups, each on its own handler so clearing one (the overlay's, say) never cancels
 * another: Pass expiry, a minutes Limit running out, the next change of the rules (session end,
 * Schedule edge, Pause lifting, midnight), and the Heartbeat.
 */
class RuleTimers(private val context: Context) {
  private val passHandler = Handler(Looper.getMainLooper())
  private val limitHandler = Handler(Looper.getMainLooper())
  private val rulesHandler = Handler(Looper.getMainLooper())
  private val beatHandler = Handler(Looper.getMainLooper())
  private val passTimers = mutableMapOf<String, Runnable>()

  /** Runs [action] when the Pass ends. One timer per app: a newer Pass for the same app replaces the older. */
  fun passExpires(pkg: String, expiresAtMillis: Long, action: () -> Unit) {
    passTimers.remove(pkg)?.let { passHandler.removeCallbacks(it) }
    val timer = Runnable {
      passTimers.remove(pkg)
      action()
    }
    passTimers[pkg] = timer
    passHandler.postDelayed(timer, maxOf(expiresAtMillis - System.currentTimeMillis(), 0L) + 50)
  }

  /** Block mid-use when a minutes Limit runs out while the app stays in front. */
  fun limitIn(ms: Long, action: () -> Unit) {
    limitHandler.removeCallbacksAndMessages(null)
    limitHandler.postDelayed(action, ms + 50)
  }

  fun clearLimit() = limitHandler.removeCallbacksAndMessages(null)

  /** Runs [block] on the main thread, ordered with the rules wake-up. */
  fun post(block: () -> Unit) { rulesHandler.post(block) }

  /** Wakes [wake] at the next thing that changes the rules, replacing any earlier wake-up. */
  fun wakeAtNextRuleChange(wake: Runnable) {
    rulesHandler.removeCallbacks(wake)
    val now = System.currentTimeMillis()
    val pause = BlockerPrefs.pause(context)
    val next = listOfNotNull(
      BlockerPrefs.sessions(context).active()?.endMillis,
      Schedules.nextChange(SystemClock, BlockerPrefs.loadSchedules(context)),
      HabitGates.nextChange(SystemClock, BlockerPrefs.loadHabitGates(context)),
      if (pause.isPaused()) pause.untilMillis() else null,
      BlockerPrefs.payment(context).untilMillis(),
      // Local midnight: Limits and Pass caps reset, so an app in front at 00:00 is re-evaluated.
      SystemClock.nextMidnight(now),
    ).minOrNull()
    if (next != null) rulesHandler.postDelayed(wake, maxOf(next - now, 0L) + 50)
  }

  fun cancelWake(wake: Runnable) = rulesHandler.removeCallbacks(wake)

  private val beat = object : Runnable {
    override fun run() {
      BlockerPrefs.writeHeartbeat(context)
      if (SiteVpnService.instanceRunning) BlockerPrefs.writeVpnHeartbeat(context)
      beatHandler.postDelayed(this, HEARTBEAT_MS)
    }
  }

  fun startHeartbeat() {
    beatHandler.removeCallbacks(beat)
    beat.run()
  }

  fun stopHeartbeat() = beatHandler.removeCallbacks(beat)

  fun cancelAll() {
    stopHeartbeat()
    limitHandler.removeCallbacksAndMessages(null)
    passHandler.removeCallbacksAndMessages(null)
    rulesHandler.removeCallbacksAndMessages(null)
    passTimers.clear()
  }

  private companion object {
    const val HEARTBEAT_MS = 30_000L
  }
}

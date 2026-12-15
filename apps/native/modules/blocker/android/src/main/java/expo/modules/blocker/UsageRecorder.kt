package expo.modules.blocker

import android.content.Context
import app.screentimesaver.rules.BlockEvent
import app.screentimesaver.rules.Outcome
import app.screentimesaver.rules.RulesEngine

/**
 * Writes down what happened: Stays and opens (for the app's usage totals and the engine's counters) and
 * Block outcomes (for the queue the app drains into SQLite).
 */
class UsageRecorder(private val context: Context, private val engine: RulesEngine) {
  /** Counters are kept for Blocklist apps and apps with a Limit. */
  fun isTracked(pkg: String): Boolean =
    pkg in BlockerPrefs.loadBlocklist(context) || BlockerPrefs.loadLimits(context).any { pkg in it.packages }

  fun opened(pkg: String) {
    if (isTracked(pkg)) engine.recordOpen(pkg)
    if (pkg in BlockerPrefs.loadBlocklist(context)) BlockerPrefs.nudges(context).recordOpen(pkg)
  }

  fun stayEnded(pkg: String, startMillis: Long, endMillis: Long) {
    BlockerPrefs.recordStay(context, pkg, startMillis, endMillis)
    BlockerPrefs.addStayToWidget(context, startMillis, endMillis)
    if (isTracked(pkg)) engine.recordStay(pkg, startMillis, endMillis)
  }

  fun outcome(pkg: String, outcome: Outcome, reason: String? = null, note: String? = null): BlockEvent {
    val event = engine.recordOutcome(pkg, outcome, reason, note)
    BlockerPrefs.recordEvent(context, event)
    return event
  }
}

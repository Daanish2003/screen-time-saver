package expo.modules.blocker

import android.content.Context
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/**
 * The queues the app drains into SQLite. Each get returns Wire lines, oldest first; each remove drops
 * the first `count` lines (what JS read), keeping any added since.
 */
internal fun ModuleDefinitionBuilder.queuesApi(context: () -> Context) {
  // Block outcomes (Wire.event).
  Function("getBlockEvents") { BlockerPrefs.events(context()).map { it.toLine() } }
  Function("removeBlockEvents") { count: Int -> BlockerPrefs.removeEvents(context(), count) }

  // Stays (Wire.stay); the app rolls them into daily totals.
  Function("getStays") { BlockerPrefs.stays(context()) }
  Function("removeStays") { count: Int -> BlockerPrefs.removeStays(context(), count) }

  // Finished sessions (Wire.sessionRecord).
  Function("getSessionRecords") { BlockerPrefs.sessions(context()).records().map { it.toLine() } }
  Function("removeSessionRecords") { count: Int -> BlockerPrefs.sessions(context()).removeRecords(count) }

  // Finished Pause periods (Wire.pauseRecord).
  Function("getPauseRecords") { BlockerPrefs.pause(context()).records().map { it.toLine() } }
  Function("removePauseRecords") { count: Int -> BlockerPrefs.pause(context()).removeRecords(count) }

  // Ended Nudges (Wire.nudge).
  Function("getNudges") {
    BlockerPrefs.nudges(context()).apply { closeStalePending() }.records().map { it.toLine() }
  }
  Function("removeNudges") { count: Int -> BlockerPrefs.nudges(context()).removeRecords(count) }
}

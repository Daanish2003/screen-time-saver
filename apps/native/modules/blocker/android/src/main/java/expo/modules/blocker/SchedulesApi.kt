package expo.modules.blocker

import android.content.Context
import app.screentimesaver.rules.BridgeInput
import app.screentimesaver.rules.Pause
import app.screentimesaver.rules.Schedule
import app.screentimesaver.rules.Schedules
import app.screentimesaver.rules.Wire
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Schedules and Pause mode. */
internal fun ModuleDefinitionBuilder.schedulesApi(context: () -> Context) {
  // One Wire.schedule line per Schedule (Group members resolved); the service enforces them.
  Function("setSchedules") { lines: List<String> ->
    val clean = BridgeInput.lines(lines, Schedule::parse) ?: return@Function false
    BlockerPrefs.saveSchedules(context(), clean)
    FocusCoordinator.sessionChanged(context())
    true
  }
  // Ids of the Schedules whose window is open right now.
  Function("getActiveScheduleIds") {
    Schedules.activeIds(SystemClock, BlockerPrefs.loadSchedules(context()))
  }

  // Pause mode suspends blocks, Limits, Schedules and Nudges. Refused during a Focus Session, Beast Mode or a Schedule running as one.
  Function("startPause") { untilMillis: Double? ->
    val c = context()
    val allowed = Pause.canStart(
      BlockerPrefs.sessions(c).mode(),
      Schedules.modeNow(SystemClock, BlockerPrefs.loadSchedules(c)),
    )
    val started = allowed && BlockerPrefs.pause(c).start(untilMillis?.toLong())
    if (started) FocusCoordinator.sessionChanged(c)
    started
  }
  Function("endPause") {
    val c = context()
    val ended = BlockerPrefs.pause(c).end()
    if (ended) FocusCoordinator.sessionChanged(c)
    ended
  }
  // A Wire.pause line while paused, else null.
  Function("getPause") {
    val pause = BlockerPrefs.pause(context())
    pause.current()?.let { Wire.pause.encode(Wire.PauseState(it.startMillis, pause.untilMillis())) }
  }
}

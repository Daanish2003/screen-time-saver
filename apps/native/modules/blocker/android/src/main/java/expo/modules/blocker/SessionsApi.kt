package expo.modules.blocker

import android.content.Context
import app.screentimesaver.rules.BridgeInput
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/**
 * Focus Sessions: the native side owns the timer so the service and Quick Settings tile work with the
 * app closed.
 */
internal fun ModuleDefinitionBuilder.sessionsApi(context: () -> Context) {
  Function("startSession") { mode: String, minutes: Int ->
    val c = context()
    val m = BridgeInput.sessionMode(mode) ?: return@Function false
    val mins = BridgeInput.sessionMinutes(minutes) ?: return@Function false
    val started = BlockerPrefs.sessions(c).start(m, mins) != null
    if (started) FocusCoordinator.sessionChanged(c)
    started
  }
  // A Wire.session line, or null.
  Function("getSession") { BlockerPrefs.sessions(context()).active()?.toLine() }
  Function("endSessionEarly") {
    val c = context()
    val ended = BlockerPrefs.sessions(c).endEarly()
    if (ended) FocusCoordinator.sessionChanged(c)
    ended
  }
  Function("showEmergencyExit") { BlockerService.instance?.showEmergencyExit() ?: false }
}

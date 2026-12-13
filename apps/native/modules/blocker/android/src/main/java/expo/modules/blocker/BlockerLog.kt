package expo.modules.blocker

import android.content.Context
import android.content.pm.ApplicationInfo
import android.util.Log
import app.screentimesaver.rules.Clock

/**
 * Logcat events that scripts and emulator tests read (block_shown, outcome_recorded, ...). They name the
 * app that was blocked or nudged, so they are written only when the app is debuggable.
 */
object BlockerLog {
  const val TAG = "STSaverBlocker"

  fun i(c: Context, message: String) {
    if (c.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) Log.i(TAG, message)
  }
}

/** The one wall clock for the Android side; the rules engine takes it as a [Clock]. */
object SystemClock : Clock {
  override fun nowMillis() = System.currentTimeMillis()
}

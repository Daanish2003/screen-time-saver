package expo.modules.blocker

import android.content.Context
import android.content.pm.ApplicationInfo
import android.util.Log
import app.screentimesaver.rules.AnchorStore
import app.screentimesaver.rules.Clock
import app.screentimesaver.rules.MonotonicClock
import app.screentimesaver.rules.TamperGuardClock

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

/** Wall clock plus elapsed-realtime (monotonic) as the two raw sources. */
private object RawWallClock : Clock {
  override fun nowMillis() = System.currentTimeMillis()
}

private object ElapsedRealtime : MonotonicClock {
  override fun elapsedMillis() = android.os.SystemClock.elapsedRealtime()
}

/**
 * The one clock for the Android side; the rules engine takes it as a [Clock]. Passes, Focus Sessions and
 * Pause measure time on the monotonic clock, so changing the device time does not shorten or extend them;
 * a big jump is logged as an Unprotected gap. [install] is called with a Context before first use (the
 * anchor and the gap list live in SharedPreferences); until then it is the plain wall clock.
 */
object SystemClock : Clock {
  @Volatile private var guard: TamperGuardClock? = null

  fun install(c: Context) {
    if (guard != null) return
    val app = c.applicationContext ?: c
    synchronized(this) {
      if (guard == null) guard = TamperGuardClock(RawWallClock, ElapsedRealtime, PrefsAnchorStore(app)) { gap ->
        BlockerPrefs.recordGap(app, gap)
      }
    }
  }

  override fun nowMillis() = guard?.nowMillis() ?: System.currentTimeMillis()

  private class PrefsAnchorStore(private val c: Context) : AnchorStore {
    private fun p() = c.getSharedPreferences("blocker_clock", Context.MODE_PRIVATE)
    override fun load(): Pair<Long, Long>? {
      val p = p()
      if (!p.contains("wall")) return null
      return p.getLong("wall", 0L) to p.getLong("elapsed", 0L)
    }
    override fun save(wallMillis: Long, elapsedMillis: Long) {
      p().edit().putLong("wall", wallMillis).putLong("elapsed", elapsedMillis).apply()
    }
  }
}

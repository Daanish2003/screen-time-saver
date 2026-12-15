package app.screentimesaver.rules

/** Time since boot that only moves forward and ignores the user's date/time settings (Android: elapsedRealtime). */
interface MonotonicClock {
    fun elapsedMillis(): Long
}

/** Where the (wall, monotonic) anchor pair is kept so it survives the process dying. */
interface AnchorStore {
    fun load(): Pair<Long, Long>?
    fun save(wallMillis: Long, elapsedMillis: Long)
}

class InMemoryAnchorStore : AnchorStore {
    private var anchor: Pair<Long, Long>? = null
    override fun load() = anchor
    override fun save(wallMillis: Long, elapsedMillis: Long) { anchor = wallMillis to elapsedMillis }
}

/**
 * A [Clock] whose "now" cannot be moved by changing the device's date or time. It remembers an anchor
 * (wall time, monotonic time) from when the two last agreed and reports `anchorWall + monotonic delta`.
 * Pass, Focus Session and Pause durations built on it keep their real length.
 *
 * While the wall clock stays within [toleranceMillis] of that value (normal drift, network time sync)
 * the anchor follows it. A bigger difference is a tamper signal: it is reported once per anchor through
 * [onGap] as an Unprotected gap (from the last time the clocks agreed to now), and the anchor is held.
 * A reboot (the monotonic clock went backwards) starts a new anchor from the wall clock.
 */
class TamperGuardClock(
    private val wall: Clock,
    private val monotonic: MonotonicClock,
    private val store: AnchorStore,
    private val toleranceMillis: Long = TOLERANCE_MILLIS,
    private val onGap: (Gap) -> Unit = {},
) : Clock {
    private var jumpReportedFor: Long? = null

    // Secondary constructor so a trailing lambda reads naturally: TamperGuardClock(w, m, s) { gap -> ... }
    constructor(wall: Clock, monotonic: MonotonicClock, store: AnchorStore, onGap: (Gap) -> Unit) :
        this(wall, monotonic, store, TOLERANCE_MILLIS, onGap)

    @Synchronized
    override fun nowMillis(): Long {
        val wallNow = wall.nowMillis()
        val elapsed = monotonic.elapsedMillis()
        val anchor = store.load()
        if (anchor == null || elapsed < anchor.second) {
            store.save(wallNow, elapsed)
            jumpReportedFor = null
            return wallNow
        }
        val trusted = anchor.first + (elapsed - anchor.second)
        if (kotlin.math.abs(wallNow - trusted) <= toleranceMillis) {
            store.save(wallNow, elapsed)
            jumpReportedFor = null
            return wallNow
        }
        if (jumpReportedFor != anchor.first) {
            jumpReportedFor = anchor.first
            onGap(Gap(anchor.first, maxOf(trusted, anchor.first + 1)))
        }
        return trusted
    }

    override fun offsetMillis(millis: Long): Long = wall.offsetMillis(millis)

    companion object {
        /** Wall and monotonic time may differ by this much before it counts as tampering. */
        const val TOLERANCE_MILLIS = 120_000L
    }
}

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
 *
 * A jump that then stays put (the wall clock keeps the same offset from the trusted time, within
 * tolerance) for [resyncAfterMillis] is accepted as the owner's real correction and the anchor moves to
 * the wall clock once. Moving the clock again restarts that window, and the window lives in memory only
 * (a killed process starts it over), so tampering cannot shorten a Pass or Session that is shorter than it.
 */
class TamperGuardClock(
    private val wall: Clock,
    private val monotonic: MonotonicClock,
    private val store: AnchorStore,
    private val toleranceMillis: Long = TOLERANCE_MILLIS,
    private val resyncAfterMillis: Long = RESYNC_AFTER_MILLIS,
    private val onGap: (Gap) -> Unit = {},
) : Clock {
    private var jumpReportedFor: Long? = null
    /** Where the current steady offset was first seen: (monotonic time, wall minus trusted). */
    private var steadySince: Pair<Long, Long>? = null

    // Secondary constructor so a trailing lambda reads naturally: TamperGuardClock(w, m, s) { gap -> ... }
    constructor(wall: Clock, monotonic: MonotonicClock, store: AnchorStore, onGap: (Gap) -> Unit) :
        this(wall, monotonic, store, TOLERANCE_MILLIS, RESYNC_AFTER_MILLIS, onGap)

    @Synchronized
    override fun nowMillis(): Long {
        val wallNow = wall.nowMillis()
        val elapsed = monotonic.elapsedMillis()
        val anchor = store.load()
        if (anchor == null || elapsed < anchor.second) {
            store.save(wallNow, elapsed)
            jumpReportedFor = null
            steadySince = null
            return wallNow
        }
        val trusted = anchor.first + (elapsed - anchor.second)
        if (kotlin.math.abs(wallNow - trusted) <= toleranceMillis) {
            store.save(wallNow, elapsed)
            jumpReportedFor = null
            steadySince = null
            return wallNow
        }
        val offset = wallNow - trusted
        val since = steadySince?.takeIf { kotlin.math.abs(offset - it.second) <= toleranceMillis }
            ?: (elapsed to offset).also { steadySince = it }
        if (elapsed - since.first >= resyncAfterMillis) {
            store.save(wallNow, elapsed)
            jumpReportedFor = null
            steadySince = null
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

        /** A jump that holds this long is taken as a real clock correction (24 h). */
        const val RESYNC_AFTER_MILLIS = 24 * 60 * 60_000L
    }
}

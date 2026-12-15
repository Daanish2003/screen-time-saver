package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class FakeMonotonic(var elapsed: Long) : MonotonicClock {
    override fun elapsedMillis() = elapsed
}

class TamperGuardClockTest {
    private val wall = FakeClock(1_000_000_000L)
    private val mono = FakeMonotonic(5_000L)
    private val gaps = mutableListOf<Gap>()
    private val store = InMemoryAnchorStore()
    private fun guard() = TamperGuardClock(wall, mono, store) { gaps.add(it) }
    private val minute = 60_000L

    /** Real time passing: both clocks move. */
    private fun tick(ms: Long) { wall.now += ms; mono.elapsed += ms }

    @Test
    fun followsTheWallClockWhileItAgreesWithTheMonotonicClock() {
        val c = guard()
        tick(10 * minute)
        assertEquals(wall.now, c.nowMillis())
        assertTrue(gaps.isEmpty())
    }

    @Test
    fun smallDriftIsToleratedAndNotAGap() {
        val c = guard()
        c.nowMillis()
        tick(minute)
        wall.now += 30_000
        assertEquals(wall.now, c.nowMillis())
        assertTrue(gaps.isEmpty())
    }

    @Test
    fun movingTheDeviceClockForwardDoesNotShortenASession() {
        val c = guard()
        val sessions = FocusSessions(c, InMemorySessionStore())
        sessions.start(Mode.FOCUS, 25)
        tick(10 * minute)
        wall.now += 24 * 60 * minute // the date is set a day ahead
        assertEquals(Mode.FOCUS, sessions.mode())
        tick(14 * minute)
        assertEquals(Mode.FOCUS, sessions.mode())
        tick(minute)
        assertEquals(Mode.NORMAL, sessions.mode())
    }

    @Test
    fun movingTheDeviceClockBackDoesNotExtendASession() {
        val c = guard()
        val sessions = FocusSessions(c, InMemorySessionStore())
        sessions.start(Mode.FOCUS, 25)
        tick(10 * minute)
        wall.now -= 24 * 60 * minute
        tick(15 * minute)
        assertEquals(Mode.NORMAL, sessions.mode())
    }

    @Test
    fun aClockJumpIsLoggedAsAnUnprotectedGap() {
        val c = guard()
        val start = c.nowMillis()
        tick(minute)
        wall.now += 3_600_000
        c.nowMillis()
        assertEquals(1, gaps.size)
        assertEquals(start, gaps[0].start)
        assertTrue(gaps[0].end > gaps[0].start)
    }

    @Test
    fun theSameJumpSeenAgainKeepsTheSameGapStart() {
        val c = guard()
        c.nowMillis()
        wall.now += 3_600_000
        c.nowMillis()
        tick(minute)
        c.nowMillis()
        assertEquals(1, gaps.map { it.start }.toSet().size)
    }

    @Test
    fun aPassKeepsItsLengthWhenTheClockMoves() {
        val c = guard()
        val engine = RulesEngine(c)
        engine.grantPass("com.x", Mode.NORMAL, REASON_CHIPS.first())!!
        val expires = engine.passExpiresAt("com.x")!!
        wall.now += 24 * 60 * minute
        tick(minute)
        assertEquals(expires, engine.passExpiresAt("com.x"))
        tick(10 * minute)
        assertNull(engine.passExpiresAt("com.x"))
    }

    @Test
    fun pauseUntilIsNotBypassedByAJump() {
        val c = guard()
        val pause = Pause(c, InMemoryPauseStore())
        pause.start(untilMillis = c.nowMillis() + 30 * minute)
        wall.now += 24 * 60 * minute
        tick(minute)
        assertTrue(pause.isPaused())
    }

    @Test
    fun aRebootRestartsTheAnchorFromTheWallClock() {
        guard().nowMillis()
        mono.elapsed = 100 // rebooted: the monotonic clock restarted
        wall.now += 3_600_000
        assertEquals(wall.now, guard().nowMillis())
        assertTrue(gaps.isEmpty())
    }

    @Test
    fun theAnchorSurvivesAProcessRestart() {
        guard().nowMillis()
        tick(minute)
        wall.now += 3_600_000
        assertEquals(wall.now - 3_600_000, guard().nowMillis())
    }

    private fun resyncing(afterMs: Long) =
        TamperGuardClock(wall, mono, store, TamperGuardClock.TOLERANCE_MILLIS, afterMs) { gaps.add(it) }

    @Test
    fun aSteadyOffsetIsAcceptedOnceItHasLastedPastTheResyncWindow() {
        val c = resyncing(afterMs = 60 * minute)
        c.nowMillis()
        tick(minute)
        wall.now += 3 * 60 * minute // the date is moved three hours ahead and left there
        val trusted = c.nowMillis()
        assertTrue(trusted < wall.now) // held to the monotonic clock at first
        tick(59 * minute)
        assertTrue(c.nowMillis() < wall.now)
        tick(2 * minute)
        assertEquals(wall.now, c.nowMillis()) // re-anchored to the wall clock
    }

    @Test
    fun movingTheClockAgainRestartsTheResyncWindow() {
        val c = resyncing(afterMs = 60 * minute)
        c.nowMillis()
        wall.now += 3 * 60 * minute
        c.nowMillis()
        tick(50 * minute)
        wall.now += 60 * minute // moved again: not a steady offset
        assertTrue(c.nowMillis() < wall.now)
        tick(50 * minute)
        assertTrue(c.nowMillis() < wall.now) // 50 minutes since the second move, not 60
    }

    @Test
    fun theDefaultNeverResyncsWithinADay() {
        val c = guard()
        c.nowMillis()
        wall.now += 3 * 60 * minute
        c.nowMillis()
        tick(23 * 60 * minute)
        assertTrue(c.nowMillis() < wall.now)
    }
}

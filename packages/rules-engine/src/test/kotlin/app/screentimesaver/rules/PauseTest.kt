package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PauseTest {
    private val clock = FakeClock(1_000_000L)
    private val pause = Pause(clock, InMemoryPauseStore())

    @Test
    fun startingPauseRecordsAPeriodThatEndsWhenToldTo() {
        assertFalse(pause.isPaused())
        assertTrue(pause.start())
        assertTrue(pause.isPaused())
        assertFalse(pause.start()) // already paused
        clock.now += 5_000
        assertTrue(pause.end())
        assertFalse(pause.isPaused())
        assertEquals(listOf(PausePeriod(1_000_000L, 1_005_000L)), pause.records())
    }

    @Test
    fun pauseWithAnEndTimeLiftsItselfAndIsRecordedOnce() {
        pause.start(untilMillis = 1_060_000L)
        clock.now = 1_059_999L
        assertTrue(pause.isPaused())
        clock.now = 1_100_000L
        assertFalse(pause.isPaused())
        pause.isPaused()
        assertEquals(listOf(PausePeriod(1_000_000L, 1_060_000L)), pause.records())
    }

    @Test
    fun endingWhenNotPausedDoesNothing() {
        assertFalse(pause.end())
        assertEquals(emptyList(), pause.records())
    }

    @Test
    fun anOpenPeriodIsReportedWithNoEnd() {
        assertNull(pause.current())
        pause.start()
        assertEquals(PausePeriod(1_000_000L, null), pause.current())
    }

    @Test
    fun sentRecordsCanBeRemoved() {
        pause.start(); pause.end(); pause.start(); pause.end()
        pause.removeRecords(1)
        assertEquals(1, pause.records().size)
    }

    @Test
    fun periodsRoundTripThroughTheirLines() {
        assertEquals(PausePeriod(5, 9), PausePeriod.parse(PausePeriod(5, 9).toLine()))
        assertEquals(PausePeriod(5, null), PausePeriod.parse(PausePeriod(5, null).toLine()))
        assertNull(PausePeriod.parse("x"))
    }

    @Test
    fun pauseCannotStartDuringAFocusSessionBeastModeOrAFocusSchedule() {
        assertTrue(Pause.canStart(Mode.NORMAL, Mode.NORMAL))
        assertFalse(Pause.canStart(Mode.FOCUS, Mode.NORMAL))
        assertFalse(Pause.canStart(Mode.BEAST, Mode.NORMAL))
        assertFalse(Pause.canStart(Mode.NORMAL, Mode.FOCUS))
        assertFalse(Pause.canStart(Mode.NORMAL, Mode.BEAST))
    }

    @Test
    fun theStrongestOpenScheduleModeAcrossAllAppsIsReported() {
        val s = { id: String, mode: Mode -> Schedule(id, true, mode, setOf(1, 2, 3, 4, 5, 6, 7), 0, 1439, setOf("a")) }
        assertEquals(Mode.NORMAL, Schedules.modeNow(clock, emptyList()))
        assertEquals(Mode.FOCUS, Schedules.modeNow(clock, listOf(s("x", Mode.FOCUS))))
        assertEquals(Mode.BEAST, Schedules.modeNow(clock, listOf(s("x", Mode.FOCUS), s("y", Mode.BEAST))))
    }
}

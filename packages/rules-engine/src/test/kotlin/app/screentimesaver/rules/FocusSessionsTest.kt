package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class FocusSessionsTest {
    private val clock = FakeClock(1_000_000L)
    private val store = InMemorySessionStore()
    private val sessions = FocusSessions(clock, store)
    private val minute = 60_000L

    @Test
    fun startingAFocusSessionBlocksUntilItsPlannedEnd() {
        val s = sessions.start(Mode.FOCUS, 25)!!
        assertEquals(1_000_000L + 25 * minute, s.endMillis)
        assertEquals(Mode.FOCUS, sessions.mode())
        clock.now += 25 * minute - 1
        assertEquals(Mode.FOCUS, sessions.mode())
    }

    @Test
    fun withoutASessionTheModeIsNormal() {
        assertEquals(Mode.NORMAL, sessions.mode())
        assertNull(sessions.active())
    }

    @Test
    fun aSessionCompletesWhenTheTimeIsUpAndIsRecorded() {
        sessions.start(Mode.FOCUS, 15)
        clock.now += 15 * minute
        assertEquals(Mode.NORMAL, sessions.mode())
        assertEquals(
            listOf(SessionRecord(Mode.FOCUS, 1_000_000L, 15 * minute, 15 * minute, SessionOutcome.COMPLETED)),
            sessions.records(),
        )
    }

    @Test
    fun completionIsRecordedOnlyOnce() {
        sessions.start(Mode.FOCUS, 15)
        clock.now += 20 * minute
        sessions.active(); sessions.active()
        assertEquals(1, sessions.records().size)
    }

    @Test
    fun aFocusSessionCanEndEarlyAndRecordsTheActualDuration() {
        sessions.start(Mode.FOCUS, 45)
        clock.now += 10 * minute
        assertTrue(sessions.endEarly())
        assertEquals(Mode.NORMAL, sessions.mode())
        val r = sessions.records().single()
        assertEquals(SessionOutcome.ENDED_EARLY, r.outcome)
        assertEquals(10 * minute, r.actualMillis)
        assertEquals(45 * minute, r.plannedMillis)
    }

    @Test
    fun beastModeCannotEndEarly() {
        sessions.start(Mode.BEAST, 25)
        clock.now += 5 * minute
        assertFalse(sessions.endEarly())
        assertEquals(Mode.BEAST, sessions.mode())
        assertTrue(sessions.records().isEmpty())
    }

    @Test
    fun emergencyExitEndsABeastSession() {
        sessions.start(Mode.BEAST, 60)
        clock.now += 7 * minute
        assertTrue(sessions.emergencyExit())
        assertEquals(Mode.NORMAL, sessions.mode())
        val r = sessions.records().single()
        assertEquals(SessionOutcome.EMERGENCY_EXIT, r.outcome)
        assertEquals(7 * minute, r.actualMillis)
    }

    @Test
    fun emergencyExitIsOnlyForBeastMode() {
        sessions.start(Mode.FOCUS, 25)
        assertFalse(sessions.emergencyExit())
        assertEquals(Mode.FOCUS, sessions.mode())
    }

    @Test
    fun cannotStartWhileOneIsRunningOrWithBadInput() {
        assertTrue(sessions.start(Mode.FOCUS, 25) != null)
        assertNull(sessions.start(Mode.BEAST, 25))
        clock.now += 30 * minute
        assertNull(sessions.start(Mode.NORMAL, 25))
        assertNull(sessions.start(Mode.FOCUS, 0))
        assertTrue(sessions.start(Mode.BEAST, 25) != null) // the old one expired
    }

    @Test
    fun theServiceBeingSwitchedOffIsAlertWorthyOnlyDuringASession() {
        assertFalse(sessions.shouldAlertServiceDisabled())
        sessions.start(Mode.FOCUS, 25)
        assertTrue(sessions.shouldAlertServiceDisabled())
        clock.now += 26 * minute
        assertFalse(sessions.shouldAlertServiceDisabled())
    }

    @Test
    fun recordsRoundTripThroughTheirLineFormatAndCanBeDrained() {
        sessions.start(Mode.BEAST, 25)
        clock.now += 25 * minute
        val r = sessions.records().single()
        assertEquals(r, SessionRecord.parse(r.toLine()))
        assertEquals("""{"v":1,"mode":"BEAST","start":1000000,"planned":1500000,"actual":1500000,"outcome":"COMPLETED"}""", r.toLine())
        sessions.removeRecords(1)
        assertTrue(sessions.records().isEmpty())
        assertNull(SessionRecord.parse("junk"))
    }

    @Test
    fun theStoredSessionRoundTripsThroughItsLine() {
        val s = FocusSession(Mode.BEAST, 5L, 60_000L)
        assertEquals(s, FocusSession.parse(s.toLine()))
        assertNull(FocusSession.parse("NORMAL 1 2"))
    }
}

class EmergencyExitGateTest {
    private val clock = FakeClock(0L)
    private val gate = EmergencyExitGate(clock)

    @Test
    fun holdingForThirtySecondsUnlocksThePhraseStep() {
        gate.pressDown()
        clock.now = 29_999
        assertFalse(gate.holdComplete())
        clock.now = 30_000
        assertTrue(gate.holdComplete())
    }

    @Test
    fun releasingEarlyResetsTheHold() {
        gate.pressDown()
        clock.now = 20_000
        gate.release()
        clock.now = 60_000
        assertFalse(gate.holdComplete())
        gate.pressDown()
        clock.now = 85_000
        assertFalse(gate.holdComplete())
    }

    @Test
    fun theHoldStaysCompleteOnceReached() {
        gate.pressDown()
        clock.now = 31_000
        assertTrue(gate.holdComplete())
        gate.release()
        assertTrue(gate.holdComplete())
    }

    @Test
    fun exitNeedsThePhraseTypedExactlyAfterTheHold() {
        assertFalse(gate.canExit(gate.phrase))
        gate.pressDown()
        clock.now = 30_000
        assertFalse(gate.canExit("nope"))
        assertTrue(gate.canExit("  " + gate.phrase + " "))
        assertFalse(gate.canExit(gate.phrase.uppercase()))
    }

    @Test
    fun eachAttemptGetsADifferentRandomPhrase() {
        val phrases = (1..20).map { EmergencyExitGate(clock).phrase }.toSet()
        assertTrue(phrases.size > 15)
    }

    @Test
    fun aPhraseFromAnEarlierAttemptDoesNotUnlockTheExit() {
        val earlier = EmergencyExitGate(clock, ExitPhrase.generate(kotlin.random.Random(1))).phrase
        val later = EmergencyExitGate(clock, ExitPhrase.generate(kotlin.random.Random(2)))
        later.pressDown()
        clock.now = 30_000
        assertFalse(later.canExit(earlier))
        assertTrue(later.canExit(later.phrase))
    }

    @Test
    fun aPhraseIsSeveralWordsAndRepeatableFromASeed() {
        val a = ExitPhrase.generate(kotlin.random.Random(7))
        assertEquals(a, ExitPhrase.generate(kotlin.random.Random(7)))
        assertEquals(ExitPhrase.WORDS_PER_PHRASE, a.split(" ").size)
    }

    @Test
    fun progressIsAFractionOfTheHold() {
        assertEquals(0.0, gate.progress())
        gate.pressDown()
        clock.now = 15_000
        assertEquals(0.5, gate.progress())
        clock.now = 99_000
        assertEquals(1.0, gate.progress())
    }
}

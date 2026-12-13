package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class NudgesTest {
    private val min = 60_000L
    private val clock = FakeClock(10_000_000L)
    private val store = InMemoryNudgeStore()
    private val nudges = Nudges(clock, store)
    private val app = "com.instagram.android"

    private fun open(pkg: String = app) = nudges.recordOpen(pkg)

    private fun assertNotNull(v: Any?, msg: String? = null) = assertTrue(v != null, msg)

    @Test
    fun tenMinutesOfContinuousUseNudges() {
        val start = clock.now
        clock.now += 9 * min
        assertNull(nudges.maybeNudge(app, start, silenced = false))
        clock.now += 1 * min
        assertEquals(NudgeTrigger.CONTINUOUS, nudges.maybeNudge(app, start, silenced = false))
    }

    @Test
    fun msUntilContinuousNudgeCountsDownFromTheStayStart() {
        val start = clock.now
        clock.now += 4 * min
        assertEquals(6 * min, nudges.msUntilContinuous(start))
        clock.now += 7 * min
        assertNull(nudges.msUntilContinuous(start))
    }

    @Test
    fun sixOpensInAnHourNudgesButFiveDoNot() {
        repeat(5) { open(); clock.now += 5 * min }
        assertNull(nudges.maybeNudge(app, clock.now, silenced = false))
        open()
        assertEquals(NudgeTrigger.OPENS, nudges.maybeNudge(app, clock.now, silenced = false))
    }

    @Test
    fun opensOlderThanAnHourDoNotCount() {
        repeat(5) { open(); clock.now += 1 * min }
        clock.now += 61 * min
        open()
        assertNull(nudges.maybeNudge(app, clock.now, silenced = false))
    }

    @Test
    fun thresholdsComeFromSettings() {
        val custom = Nudges(clock, store, NudgeSettings(enabled = true, continuousMinutes = 3, opensPerHour = 2))
        custom.recordOpen(app)
        custom.recordOpen(app)
        assertEquals(NudgeTrigger.OPENS, custom.maybeNudge(app, clock.now, silenced = false))
    }

    @Test
    fun disabledSettingNeverNudges() {
        val off = Nudges(clock, store, NudgeSettings(enabled = false))
        val start = clock.now
        clock.now += 30 * min
        assertNull(off.maybeNudge(app, start, silenced = false))
    }

    @Test
    fun silencedMeansNoNudgeAndNothingRecorded() {
        val start = clock.now
        clock.now += 10 * min
        assertNull(nudges.maybeNudge(app, start, silenced = true))
        assertEquals(NudgeTrigger.CONTINUOUS, nudges.maybeNudge(app, start, silenced = false))
    }

    @Test
    fun cooldownIsThirtyMinutesPerApp() {
        val start = clock.now
        clock.now += 10 * min
        assertNotNull(nudges.maybeNudge(app, start, false))
        clock.now += 29 * min
        assertNull(nudges.maybeNudge(app, start, false))
        // another app is unaffected
        assertNotNull(nudges.maybeNudge("com.reddit.frontpage", start, false))
        clock.now += 1 * min
        assertNotNull(nudges.maybeNudge(app, start, false))
    }

    @Test
    fun atMostFiveNudgesADay() {
        val start = clock.now
        clock.now += 10 * min
        repeat(5) { i -> assertNotNull(nudges.maybeNudge("app$i", start, false), "nudge $i") }
        assertNull(nudges.maybeNudge("app5", start, false))
        // next local day the count starts over
        clock.now = clock.dayStart(clock.dayOf(clock.now) + 1) + 11 * min
        assertNotNull(nudges.maybeNudge("app5", clock.now - 11 * min, false))
    }

    @Test
    fun acceptingCreatesAThirtyMinuteBlockAndAnAcceptedRecordWithBonus() {
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        val shownAt = clock.now
        clock.now += 1 * min
        val until = nudges.accept(app)
        assertEquals(clock.now + 30 * min, until)
        assertEquals(until, nudges.blockedUntil(app))
        clock.now = until!! - 1
        assertEquals(until, nudges.blockedUntil(app))
        clock.now = until
        assertNull(nudges.blockedUntil(app))
        assertEquals(
            listOf(NudgeRecord(shownAt, app, NudgeTrigger.CONTINUOUS, NudgeOutcome.ACCEPTED, bonus = true)),
            nudges.records(),
        )
    }

    @Test
    fun acceptingLateStillBlocksButEarnsNoBonus() {
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        clock.now += 3 * min
        assertNotNull(nudges.accept(app))
        assertFalse(nudges.records().single().bonus)
    }

    @Test
    fun acceptingWithNothingPendingDoesNotBlock() {
        assertNull(nudges.accept(app))
        assertNull(nudges.blockedUntil(app))
    }

    @Test
    fun leavingWithinTwoMinutesEarnsTheBonus() {
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        clock.now += 119_000
        nudges.onLeft(app)
        val r = nudges.records().single()
        assertEquals(NudgeOutcome.LEFT, r.outcome)
        assertTrue(r.bonus)
    }

    @Test
    fun leavingAfterTwoMinutesIsIgnoredWithoutBonus() {
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        clock.now += 121_000
        nudges.onLeft(app)
        val r = nudges.records().single()
        assertEquals(NudgeOutcome.IGNORED, r.outcome)
        assertFalse(r.bonus)
    }

    @Test
    fun dismissingEarnsNothing() {
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        nudges.dismiss(app)
        val r = nudges.records().single()
        assertEquals(NudgeOutcome.DISMISSED, r.outcome)
        assertFalse(r.bonus)
        nudges.onLeft(app) // already resolved: nothing more is recorded
        assertEquals(1, nudges.records().size)
    }

    @Test
    fun aStalePendingNudgeIsClosedAsIgnoredWhenTheNextOneComes() {
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        clock.now += 5 * min
        nudges.maybeNudge("other", start, false)
        assertEquals(NudgeOutcome.IGNORED, nudges.records().single().outcome)
    }

    @Test
    fun bonusIsCappedAtThreePerDay() {
        val start = clock.now
        clock.now += 10 * min
        repeat(4) { i ->
            val pkg = "app$i"
            nudges.maybeNudge(pkg, start, false)
            clock.now += 10_000
            nudges.onLeft(pkg)
        }
        assertEquals(listOf(true, true, true, false), nudges.records().map { it.bonus })
    }

    @Test
    fun recordsRoundTripAndCanBeRemovedAfterDraining() {
        val r = NudgeRecord(123L, app, NudgeTrigger.OPENS, NudgeOutcome.LEFT, bonus = true)
        assertEquals("""{"v":1,"at":123,"pkg":"$app","trigger":"OPENS","outcome":"LEFT","bonus":true}""", r.toLine())
        assertEquals(r, NudgeRecord.parse(r.toLine()))
        assertNull(NudgeRecord.parse("garbage"))
        val start = clock.now
        clock.now += 10 * min
        nudges.maybeNudge(app, start, false)
        nudges.dismiss(app)
        nudges.removeRecords(1)
        assertEquals(emptyList(), nudges.records())
    }

    @Test
    fun timedBlockDecidesBlockWithoutContinue() {
        val engine = RulesEngine(clock)
        val bl = Blocklist.of(listOf(app))
        val d = engine.onForegroundApp(app, bl, blockedUntilMillis = clock.now + 30 * min)
        assertEquals(Decision.Block(app, canContinue = false, timed = true), d)
        // Pause still wins
        assertEquals(Decision.Allow, engine.onForegroundApp(app, bl, blockedUntilMillis = clock.now + min, paused = true))
        // expired: back to the plain Blocklist block
        assertEquals(Decision.Block(app, canContinue = true), engine.onForegroundApp(app, bl, blockedUntilMillis = clock.now - 1))
    }
}

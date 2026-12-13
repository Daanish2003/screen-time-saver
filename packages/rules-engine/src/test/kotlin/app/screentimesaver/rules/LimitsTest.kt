package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class LimitsTest {
    private val day = 86_400_000L
    private val min = 60_000L
    private val clock = object : Clock {
        var now = 10 * 3_600_000L // 10:00 UTC on day 0
        override fun nowMillis() = now
        override fun dayOf(millis: Long) = millis / day
        override fun dayStart(day: Long) = day * this@LimitsTest.day
    }
    private var streak = 0
    private val engine = RulesEngine(clock, streak = { streak })
    private val app = "com.example.feed"
    private val none = Blocklist.of(emptyList())

    private fun stay(pkg: String, minutes: Long) {
        engine.recordStay(pkg, clock.now, clock.now + minutes * min)
        clock.now += minutes * min
    }

    private fun decide(pkg: String = app, limits: List<Limit>, openStart: Long? = null) =
        engine.onForegroundApp(pkg, none, Mode.NORMAL, limits, openStart)

    private fun over(d: Decision) = (d as? Decision.Block)?.over

    @Test
    fun dailyMinuteLimitBlocksOnceReached() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app)))
        stay(app, 29)
        assertEquals(Decision.Allow, decide(limits = limits))
        stay(app, 1)
        assertEquals(LimitOver(OverKind.MINUTES, 0, 30), over(decide(limits = limits)))
    }

    @Test
    fun reportsHowFarOverTheDailyLimit() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app)))
        stay(app, 41)
        assertEquals(LimitOver(OverKind.MINUTES, 11, 30), over(decide(limits = limits)))
    }

    @Test
    fun aGroupLimitSumsItsMembers() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app, "com.example.video")))
        stay(app, 20)
        stay("com.example.video", 15)
        assertEquals(LimitOver(OverKind.MINUTES, 5, 30), over(decide("com.example.video", limits)))
        assertEquals(LimitOver(OverKind.MINUTES, 5, 30), over(decide(app, limits)))
    }

    @Test
    fun dailyLimitResetsAtMidnight() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app)))
        stay(app, 45)
        clock.now = day + 1
        assertEquals(Decision.Allow, decide(limits = limits))
    }

    @Test
    fun aStayAcrossMidnightIsSplitBetweenTheDays() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app)))
        engine.recordStay(app, day - 20 * min, day + 20 * min)
        clock.now = day + 20 * min
        assertEquals(Decision.Allow, decide(limits = limits)) // 20 of 30 today
        clock.now = day - 1
        assertEquals(Decision.Allow, decide(limits = limits)) // 20 of 30 yesterday
    }

    @Test
    fun openLimitBlocksTheOpenPastTheLimit() {
        val limits = listOf(Limit(LimitKind.OPENS, 3, null, setOf(app)))
        repeat(3) { engine.recordOpen(app) }
        assertEquals(Decision.Allow, decide(limits = limits))
        engine.recordOpen(app)
        assertEquals(LimitOver(OverKind.OPENS, 1, 3), over(decide(limits = limits)))
    }

    @Test
    fun openLimitResetsAtMidnight() {
        val limits = listOf(Limit(LimitKind.OPENS, 1, null, setOf(app)))
        repeat(2) { engine.recordOpen(app) }
        clock.now = day + 5
        engine.recordOpen(app)
        assertEquals(Decision.Allow, decide(limits = limits))
    }

    @Test
    fun minutesPerOpenBlocksALongOpen() {
        val limits = listOf(Limit(LimitKind.OPENS, 5, 10, setOf(app)))
        engine.recordOpen(app)
        val start = clock.now
        clock.now += 9 * min
        assertEquals(Decision.Allow, decide(limits = limits, openStart = start))
        clock.now += 3 * min
        assertEquals(LimitOver(OverKind.PER_OPEN, 2, 10), over(decide(limits = limits, openStart = start)))
    }

    @Test
    fun anyLimitReachedBlocks() {
        val limits = listOf(
            Limit(LimitKind.MINUTES, 60, null, setOf(app)),
            Limit(LimitKind.OPENS, 1, null, setOf(app)),
        )
        repeat(2) { engine.recordOpen(app) }
        assertEquals(OverKind.OPENS, over(decide(limits = limits))?.kind)
    }

    @Test
    fun theLiveStayCountsTowardsTheLimit() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app)))
        stay(app, 10)
        val start = clock.now
        clock.now += 25 * min
        assertEquals(LimitOver(OverKind.MINUTES, 5, 30), over(decide(limits = limits, openStart = start)))
    }

    @Test
    fun tellsTheServiceWhenALimitWillBeReached() {
        val limits = listOf(
            Limit(LimitKind.MINUTES, 30, null, setOf(app)),
            Limit(LimitKind.OPENS, 5, 12, setOf(app)),
        )
        stay(app, 10)
        val start = clock.now
        assertEquals(12 * min, engine.msUntilLimit(app, limits, start))
        assertNull(engine.msUntilLimit("com.other", limits, start))
    }

    @Test
    fun unlimitedAppsOutsideTheBlocklistAreAllowed() {
        stay(app, 500)
        assertEquals(Decision.Allow, decide(limits = emptyList()))
    }

    @Test
    fun aPassLetsALimitedAppThrough() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(app)))
        stay(app, 40)
        engine.grantPass(app, Mode.NORMAL, "Work")
        assertEquals(Decision.Allow, decide(limits = limits))
    }

    @Test
    fun theBlockCarriesTheCostReframeFigures() {
        val limits = listOf(Limit(LimitKind.OPENS, 1, null, setOf(app)))
        streak = 6
        clock.now = 8 * day
        engine.recordOpen(app) // outside the 7-day window ending day 15
        clock.now = 12 * day
        engine.recordOpen(app)
        clock.now = 15 * day
        repeat(2) { engine.recordOpen(app) }
        engine.grantPass(app, Mode.NORMAL, "Work")
        clock.now += 6 * min
        val d = decide(limits = limits) as Decision.Block
        assertEquals(6, d.streak)
        assertEquals(1, d.passesToday)
        assertEquals(3, d.opensThisWeek)
    }

    @Test
    fun limitsRoundTripThroughTheirMirroredLine() {
        val l = Limit(LimitKind.OPENS, 5, 10, setOf("a.b", "c.d"))
        assertEquals(l, Limit.parse(l.toLine()))
        val m = Limit(LimitKind.MINUTES, 45, null, setOf("a.b"))
        assertEquals(m, Limit.parse(m.toLine()))
        assertNull(Limit.parse("nonsense"))
    }
}

package app.screentimesaver.rules

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Exempt apps (ticket #54): never blocked, never counted to a Limit, still recorded for Insights. */
class ExemptAppsTest {
    private val day = 86_400_000L
    private val min = 60_000L
    private val clock = object : Clock {
        var now = 10 * 3_600_000L
        override fun nowMillis() = now
        override fun dayOf(millis: Long) = millis / day
        override fun dayStart(day: Long) = day * this@ExemptAppsTest.day
    }
    private val counters = InMemoryCounterStore()
    private val engine = RulesEngine(clock, counters = counters)
    private val bank = "com.example.bank"
    private val feed = "com.example.feed"

    private fun stay(pkg: String, minutes: Long) {
        engine.recordStay(pkg, clock.now, clock.now + minutes * min)
        clock.now += minutes * min
    }

    @Test
    fun anExemptAppIsNeverBlockedEvenOnTheBlocklist() {
        val d = engine.onForegroundApp(bank, Blocklist.of(listOf(bank)), exempt = setOf(bank))
        assertEquals(Decision.Allow, d)
    }

    @Test
    fun anExemptAppIsNeverBlockedInBeastMode() {
        val d = engine.onForegroundApp(bank, Blocklist.of(listOf(bank)), Mode.BEAST, exempt = setOf(bank))
        assertEquals(Decision.Allow, d)
    }

    @Test
    fun anExemptAppIsNeverBlockedByATimedNudgeBlock() {
        val d = engine.onForegroundApp(
            bank, Blocklist.of(emptyList()), blockedUntilMillis = clock.now + 30 * min, exempt = setOf(bank),
        )
        assertEquals(Decision.Allow, d)
    }

    @Test
    fun otherAppsAreStillBlocked() {
        val d = engine.onForegroundApp(feed, Blocklist.of(listOf(feed)), exempt = setOf(bank))
        assertTrue(d is Decision.Block)
    }

    @Test
    fun exemptTimeDoesNotCountTowardAGroupLimit() {
        val limits = listOf(Limit(LimitKind.MINUTES, 30, null, setOf(feed, bank)))
        stay(bank, 40)
        val d = engine.onForegroundApp(feed, Blocklist.of(emptyList()), limits = limits, exempt = setOf(bank))
        assertEquals(Decision.Allow, d)
    }

    @Test
    fun exemptTimeIsStillRecordedForInsights() {
        stay(bank, 12)
        assertEquals(12 * min, counters.get(0, bank).ms)
    }

    @Test
    fun mergesEverySourceAndDropsBlanks() {
        val merged = ExemptApps.merge(
            bundled = listOf("a.bank"),
            upiDiscovered = listOf("b.upi", " "),
            defaultDialer = "c.dialer",
            defaultSms = null,
            owner = listOf("d.mine"),
        )
        assertEquals(setOf("a.bank", "b.upi", "c.dialer", "d.mine"), merged)
    }

    @Test
    fun explainsWhyAnAppIsExempt() {
        val m = ExemptApps.reasons(
            bundled = listOf("a.bank"), upiDiscovered = listOf("b.upi"),
            defaultDialer = "c.dialer", defaultSms = "e.sms", owner = listOf("d.mine"),
        )
        assertEquals(ExemptReason.BUNDLED, m["a.bank"])
        assertEquals(ExemptReason.UPI, m["b.upi"])
        assertEquals(ExemptReason.DIALER, m["c.dialer"])
        assertEquals(ExemptReason.SMS, m["e.sms"])
        assertEquals(ExemptReason.OWNER, m["d.mine"])
    }

    @Test
    fun theBundledListMatchesTheSharedFixtureAndHasNoDuplicates() {
        val shared = File("../wire-fixtures/exempt-bundled.tsv").readLines()
            .filter { it.isNotBlank() && !it.startsWith("#") }.map { it.split('\t')[0] }
        assertEquals(shared, ExemptApps.BUNDLED)
        assertEquals(shared.size, shared.toSet().size)
    }
}

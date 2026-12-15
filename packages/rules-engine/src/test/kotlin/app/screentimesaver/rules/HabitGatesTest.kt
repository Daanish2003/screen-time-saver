package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

class HabitGatesTest {
    private val hour = 3_600_000L
    private val day = 24 * hour
    private val t0 = 19_723L * day + 10 * hour // 10:00 UTC
    private val clock = FakeClock(t0)
    private val engine = RulesEngine(clock)
    private val app = "com.instagram.android"
    private val list = Blocklist.of(listOf(app))
    private val midnight = 19_724L * day

    private fun gate(clearedUntil: Long? = null, pkgs: Set<String> = setOf(app)) = HabitGate("run", pkgs, clearedUntil)

    private fun decide(
        gates: List<HabitGate>,
        blocklist: Blocklist = list,
        exempt: Set<String> = emptySet(),
        paymentMode: Boolean = false,
    ) = engine.onForegroundApp(app, blocklist, gates = gates, exempt = exempt, paymentMode = paymentMode)

    @Test
    fun aGatedBlockHasNoContinue() {
        val d = assertIs<Decision.Block>(decide(listOf(gate())))
        assertFalse(d.canContinue)
        assertTrue(d.gated)
        assertEquals(Mode.FOCUS, d.mode)
    }

    @Test
    fun aPassDoesNotOpenAGatedBlock() {
        engine.grantPass(app, Mode.NORMAL, "Work")
        assertIs<Decision.Block>(decide(listOf(gate())))
    }

    @Test
    fun theGateClearsWhenTheHabitIsLoggedToday() {
        val d = assertIs<Decision.Block>(decide(listOf(gate(clearedUntil = midnight))))
        assertFalse(d.gated)
        assertTrue(d.canContinue)
    }

    @Test
    fun theGateReturnsAtMidnight() {
        val g = listOf(gate(clearedUntil = midnight))
        clock.now = midnight - 1
        assertFalse(assertIs<Decision.Block>(decide(g)).gated)
        clock.now = midnight
        assertTrue(assertIs<Decision.Block>(decide(g)).gated)
    }

    @Test
    fun aGateHoldsEvenWhenTheAppIsNotOnTheBlocklist() {
        assertTrue(assertIs<Decision.Block>(decide(listOf(gate()), blocklist = Blocklist.of(emptyList()))).gated)
    }

    @Test
    fun aGateOnAnotherAppDoesNothing() {
        assertEquals(Decision.Allow, decide(listOf(gate(pkgs = setOf("com.other"))), blocklist = Blocklist.of(emptyList())))
    }

    @Test
    fun paymentModeOverridesTheGate() {
        assertEquals(Decision.Allow, decide(listOf(gate()), paymentMode = true))
    }

    @Test
    fun exemptAppsOverrideTheGate() {
        assertEquals(Decision.Allow, decide(listOf(gate()), exempt = setOf(app)))
    }

    @Test
    fun nextChangeIsWhenTheClearEnds() {
        assertEquals(midnight, HabitGates.nextChange(clock, listOf(gate(clearedUntil = midnight), gate())))
        assertEquals(null, HabitGates.nextChange(clock, listOf(gate())))
    }

    @Test
    fun gateLinesRoundTripAndRejectBadInput() {
        val g = gate(clearedUntil = midnight)
        assertEquals(g, HabitGate.parse(g.toLine()))
        assertEquals(null, HabitGate.parse("""{"v":1,"habit":"","pkgs":["a"]}"""))
    }
}

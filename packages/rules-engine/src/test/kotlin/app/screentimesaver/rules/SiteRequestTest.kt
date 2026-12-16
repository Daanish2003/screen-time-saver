package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertTrue

class SiteRequestTest {
    private val clock = FakeClock(1_000_000L)
    private val engine = RulesEngine(clock)
    private val sites = setOf("reddit.com")

    private fun request(host: String, inFront: Boolean = true, paymentMode: Boolean = false, paused: Boolean = false) =
        engine.onSiteRequest(host, sites, inFront, paymentMode = paymentMode, paused = paused)

    @Test
    fun aSiteNotOnTheBlocklistLoadsNormally() {
        assertEquals(SiteDecision.Allow, request("example.com"))
        assertEquals(SiteDecision.Allow, request("notreddit.com"))
    }

    @Test
    fun aBlockedSiteAndItsSubdomainsShowTheBlockScreenWhenTheAppInFrontAsked() {
        val d = request("old.reddit.com")
        assertIs<SiteDecision.Show>(d)
        assertEquals("reddit.com", d.block.pkg)
        assertTrue(d.block.canContinue)
    }

    @Test
    fun aBackgroundRequestIsDroppedSilently() {
        assertEquals(SiteDecision.Drop, request("reddit.com", inFront = false))
    }

    @Test
    fun paymentModeAndPauseSuspendSiteBlockingLikeAppBlocking() {
        assertEquals(SiteDecision.Allow, request("reddit.com", paymentMode = true))
        assertEquals(SiteDecision.Allow, request("reddit.com", paused = true))
    }

    @Test
    fun aPassLetsTheSiteThroughForFiveMinutesThenItBlocksAgain() {
        assertIs<Pass>(engine.grantPass("reddit.com", Mode.NORMAL, "Bored"))
        assertEquals(SiteDecision.Allow, request("old.reddit.com"))
        assertEquals(SiteDecision.Allow, request("reddit.com", inFront = false))
        clock.now += 5 * 60_000
        assertIs<SiteDecision.Show>(request("reddit.com"))
        assertEquals(SiteDecision.Drop, request("reddit.com", inFront = false))
    }

    @Test
    fun aSiteGetsAtMostThreePassesPerDayAndEachSiteCountsOnItsOwn() {
        repeat(3) {
            assertIs<Pass>(engine.grantPass("reddit.com", Mode.NORMAL, "Bored"))
            clock.now += 5 * 60_000
        }
        assertEquals(null, engine.grantPass("reddit.com", Mode.NORMAL, "Bored"))
        val d = request("reddit.com")
        assertIs<SiteDecision.Show>(d)
        assertEquals(false, d.block.canContinue)
        assertEquals(3, d.block.passesToday)
        assertIs<Pass>(engine.grantPass("x.com", Mode.NORMAL, "Bored"))
    }

    @Test
    fun aFocusSessionOffersNoPass() {
        val focus = engine.onSiteRequest("reddit.com", sites, true, mode = Mode.FOCUS)
        assertIs<SiteDecision.Show>(focus)
        assertEquals(false, focus.block.canContinue)
    }

    @Test
    fun siteOfMapsAHostToItsBlocklistedDomain() {
        assertEquals("reddit.com", Sites.siteOf(sites, "WWW.Old.Reddit.com."))
        assertEquals(null, Sites.siteOf(sites, "example.com"))
    }

    // Ticket #150: rules that apply to Sites. 1_000_000 ms is Thursday 1970-01-01 00:16 UTC.
    private fun always(mode: Mode) =
        Schedule("s", true, mode, (1..7).toSet(), 0, 0, setOf("reddit.com"))

    @Test
    fun aScheduleOnASiteBlocksItAsAFocusSessionWithNoPass() {
        val d = engine.onSiteRequest("old.reddit.com", sites, true, schedules = listOf(always(Mode.FOCUS)))
        assertIs<SiteDecision.Show>(d)
        assertEquals(false, d.block.canContinue)
        assertEquals(Mode.FOCUS, d.block.mode)
        assertTrue(d.block.scheduled)
    }

    @Test
    fun aScheduleBlocksASiteThatIsNotOnTheAlwaysBlockList() {
        val d = engine.onSiteRequest("reddit.com", emptySet(), true, schedules = listOf(always(Mode.BEAST)))
        assertIs<SiteDecision.Show>(d)
        assertEquals(Mode.BEAST, d.block.mode)
    }

    @Test
    fun aPassDoesNotLetAScheduledSiteThrough() {
        engine.grantPass("reddit.com", Mode.NORMAL, "Bored")
        assertIs<SiteDecision.Show>(
            engine.onSiteRequest("reddit.com", sites, true, schedules = listOf(always(Mode.FOCUS))),
        )
    }

    @Test
    fun aScheduleOutsideItsWindowDoesNotBlockAnUnlistedSite() {
        val off = Schedule("s", true, Mode.FOCUS, (1..7).toSet(), 600, 700, setOf("reddit.com"))
        assertEquals(SiteDecision.Allow, engine.onSiteRequest("reddit.com", emptySet(), true, schedules = listOf(off)))
    }

    @Test
    fun aLockedHabitGateHoldsASiteWithNoPassUntilTheHabitIsLogged() {
        val locked = HabitGate("h", setOf("reddit.com"), null)
        val d = engine.onSiteRequest("reddit.com", emptySet(), true, gates = listOf(locked))
        assertIs<SiteDecision.Show>(d)
        assertTrue(d.block.gated)
        assertEquals(false, d.block.canContinue)
        val cleared = HabitGate("h", setOf("reddit.com"), clock.now + 1000)
        assertEquals(SiteDecision.Allow, engine.onSiteRequest("reddit.com", emptySet(), true, gates = listOf(cleared)))
        assertIs<SiteDecision.Show>(engine.onSiteRequest("reddit.com", sites, true, gates = listOf(cleared)))
    }

    @Test
    fun aGatedSiteRequestedInTheBackgroundIsDropped() {
        val locked = HabitGate("h", setOf("reddit.com"), null)
        assertEquals(SiteDecision.Drop, engine.onSiteRequest("reddit.com", emptySet(), false, gates = listOf(locked)))
    }

    @Test
    fun trafficFromAnExemptAppIsNeverFiltered() {
        assertEquals(
            SiteDecision.Allow,
            engine.onSiteRequest("reddit.com", sites, true, mode = Mode.BEAST, fromExempt = true,
                schedules = listOf(always(Mode.BEAST)), gates = listOf(HabitGate("h", setOf("reddit.com")))),
        )
    }

    @Test
    fun paymentModeSuspendsScheduleAndGateBlockingAndItResumesAfter() {
        val args = { pay: Boolean ->
            engine.onSiteRequest("reddit.com", sites, true, paymentMode = pay,
                schedules = listOf(always(Mode.BEAST)), gates = listOf(HabitGate("h", setOf("reddit.com"))))
        }
        assertEquals(SiteDecision.Allow, args(true))
        assertIs<SiteDecision.Show>(args(false))
    }

    @Test
    fun withTheBlockerServiceDownABlockedSiteStillFailsToLoad() {
        // SiteVpnService passes inFront = false when BlockerService is not running: no screen, but the Site stays blocked.
        assertIs<SiteDecision.Drop>(request("reddit.com", inFront = false))
    }
}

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
}

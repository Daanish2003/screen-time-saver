package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class FakeClock(var now: Long) : Clock {
    override fun nowMillis(): Long = now
    override fun offsetMillis(millis: Long): Long = 0 // UTC, deterministic
}

class RulesEngineTest {
    private val clock = FakeClock(1_000L)
    private val engine = RulesEngine(clock)

    @Test
    fun opensOfABlocklistAppAreBlocked() {
        val blocklist = Blocklist.of(listOf("com.android.chrome"))
        assertEquals(Decision.Block("com.android.chrome", canContinue = true), engine.onForegroundApp("com.android.chrome", blocklist))
    }

    @Test
    fun appsOutsideTheBlocklistAreAllowed() {
        val blocklist = Blocklist.of(listOf("com.android.chrome"))
        assertEquals(Decision.Allow, engine.onForegroundApp("com.android.settings", blocklist))
    }

    @Test
    fun blocklistIgnoresBlankEntriesAndWhitespace() {
        val blocklist = Blocklist.of(listOf(" com.android.chrome ", "", "  "))
        assertEquals(setOf("com.android.chrome"), blocklist.packages)
    }

    @Test
    fun goBackIsRecordedWithAppTimeAndOutcome() {
        clock.now = 42_000L
        assertEquals(
            BlockEvent(pkg = "com.android.chrome", atMillis = 42_000L, outcome = Outcome.WENT_BACK),
            engine.recordOutcome("com.android.chrome", Outcome.WENT_BACK),
        )
    }

    @Test
    fun blockEventsRoundTripThroughTheirStoredLine() {
        val event = BlockEvent("com.android.chrome", 42_000L, Outcome.WENT_BACK)
        assertEquals("""{"v":1,"at":42000,"pkg":"com.android.chrome","outcome":"WENT_BACK"}""", event.toLine())
        assertEquals(event, BlockEvent.parse(event.toLine()))
        assertEquals(null, BlockEvent.parse("garbage"))
    }

    private val chrome = "com.android.chrome"
    private val list = Blocklist.of(listOf(chrome))
    private val min = 60_000L

    @Test
    fun continueGrantsAFiveMinutePassThatAllowsTheApp() {
        assertEquals(Pass(chrome, 1_000L + 5 * min), engine.grantPass(chrome, Mode.NORMAL, "Bored"))
        clock.now = 1_000L + 5 * min - 1
        assertEquals(Decision.Allow, engine.onForegroundApp(chrome, list))
    }

    @Test
    fun theBlockScreenReturnsWhenThePassEnds() {
        engine.grantPass(chrome, Mode.NORMAL, "Habit")
        clock.now = 1_000L + 5 * min
        assertEquals(Decision.Block(chrome, canContinue = true, passesToday = 1), engine.onForegroundApp(chrome, list))
    }

    @Test
    fun atMostThreePassesPerAppPerDay() {
        repeat(3) {
            assertEquals(true, engine.grantPass(chrome, Mode.NORMAL, "Work") != null)
            clock.now += 5 * min
        }
        assertNull(engine.grantPass(chrome, Mode.NORMAL, "Work"))
        assertEquals(Decision.Block(chrome, canContinue = false, passesToday = 3), engine.onForegroundApp(chrome, list))
    }

    @Test
    fun theCapIsPerApp() {
        repeat(3) { engine.grantPass(chrome, Mode.NORMAL, "Work"); clock.now += 5 * min }
        assertEquals(true, engine.grantPass("com.other", Mode.NORMAL, "Work") != null)
    }

    @Test
    fun theCapResetsTheNextDay() {
        repeat(3) { engine.grantPass(chrome, Mode.NORMAL, "Work"); clock.now += 5 * min }
        clock.now = 86_400_000L + 10
        assertEquals(true, engine.grantPass(chrome, Mode.NORMAL, "Work") != null)
    }

    @Test
    fun noContinueInFocusSessionOrBeastMode() {
        assertEquals(Decision.Block(chrome, canContinue = false, mode = Mode.FOCUS), engine.onForegroundApp(chrome, list, Mode.FOCUS))
        assertEquals(Decision.Block(chrome, canContinue = false, mode = Mode.BEAST), engine.onForegroundApp(chrome, list, Mode.BEAST))
        assertNull(engine.grantPass(chrome, Mode.FOCUS, "Bored"))
        assertNull(engine.grantPass(chrome, Mode.BEAST, "Bored"))
    }

    @Test
    fun anActivePassDoesNotSurviveIntoAFocusSession() {
        engine.grantPass(chrome, Mode.NORMAL, "Bored")
        assertEquals(Decision.Block(chrome, canContinue = false, mode = Mode.FOCUS, passesToday = 1), engine.onForegroundApp(chrome, list, Mode.FOCUS))
    }

    @Test
    fun continuingIsRecordedWithItsReason() {
        clock.now = 5_000L
        engine.grantPass(chrome, Mode.NORMAL, "Look something up")
        assertEquals(
            BlockEvent(chrome, 5_000L, Outcome.CONTINUED, "Look something up"),
            engine.recordOutcome(chrome, Outcome.CONTINUED, "Look something up"),
        )
    }

    @Test
    fun eventLinesRoundTripWithAReasonContainingSpaces() {
        val e = BlockEvent(chrome, 7L, Outcome.CONTINUED, "Message someone")
        assertEquals("""{"v":1,"at":7,"pkg":"$chrome","outcome":"CONTINUED","reason":"Message someone"}""", e.toLine())
        assertEquals(e, BlockEvent.parse(e.toLine()))
    }

    @Test
    fun unknownReasonChipIsRejected() {
        assertNull(engine.grantPass(chrome, Mode.NORMAL, "because"))
    }

    @Test
    fun passExpiryIsReportedForTheService() {
        engine.grantPass(chrome, Mode.NORMAL, "Bored")
        assertEquals(1_000L + 5 * min, engine.passExpiresAt(chrome))
        clock.now += 6 * min
        assertNull(engine.passExpiresAt(chrome))
    }

    @Test
    fun theAppIsBlockedAgainAtThePassExpiryTheServiceTimerFiresAt() {
        val bl = Blocklist.of(listOf(chrome))
        engine.grantPass(chrome, Mode.NORMAL, "Bored")
        val expiry = engine.passExpiresAt(chrome)!!
        assertEquals(Decision.Allow, engine.onForegroundApp(chrome, bl))
        clock.now = expiry - 1
        assertEquals(Decision.Allow, engine.onForegroundApp(chrome, bl))
        clock.now = expiry
        assertTrue(engine.onForegroundApp(chrome, bl) is Decision.Block)
    }

    @Test
    fun nextMidnightIsTheStartOfTheFollowingLocalDay() {
        val day = 86_400_000L
        assertEquals(day, clock.nextMidnight(1_000L))
        assertEquals(2 * day, clock.nextMidnight(day)) // exactly midnight rolls to the next one
        assertEquals(2 * day, clock.nextMidnight(2 * day - 1))
    }
}

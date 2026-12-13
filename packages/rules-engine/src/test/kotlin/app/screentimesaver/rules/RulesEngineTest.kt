package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals

class FakeClock(var now: Long) : Clock {
    override fun nowMillis(): Long = now
}

class RulesEngineTest {
    private val clock = FakeClock(1_000L)
    private val engine = RulesEngine(clock)

    @Test
    fun opensOfABlocklistAppAreBlocked() {
        val blocklist = Blocklist.of(listOf("com.android.chrome"))
        assertEquals(Decision.Block("com.android.chrome"), engine.onForegroundApp("com.android.chrome", blocklist))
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
        assertEquals("42000 com.android.chrome WENT_BACK", event.toLine())
        assertEquals(event, BlockEvent.parse(event.toLine()))
        assertEquals(null, BlockEvent.parse("garbage"))
    }
}

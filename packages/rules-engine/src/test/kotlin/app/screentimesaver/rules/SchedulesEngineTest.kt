package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals

class SchedulesEngineTest {
    private val min = 60_000L
    private val hour = 60 * min
    private val monday10 = 19_723L * 24 * hour + 10 * hour
    private val clock = FakeClock(monday10)
    private val engine = RulesEngine(clock)
    private val blocklist = Blocklist.of(listOf("com.a", "com.b"))
    private val window = Schedule("s", true, Mode.FOCUS, setOf(1), 9 * 60, 17 * 60, setOf("com.a"))

    @Test
    fun aScheduleBlocksItsAppWithoutPassesDuringItsWindow() {
        val d = engine.onForegroundApp("com.a", blocklist, schedules = listOf(window)) as Decision.Block
        assertEquals(false, d.canContinue)
        assertEquals(true, d.scheduled)
        assertEquals(Mode.FOCUS, d.mode)
    }

    @Test
    fun aScheduleBlocksAnAppThatIsNotOtherwiseOnTheBlocklist() {
        val d = engine.onForegroundApp("com.a", Blocklist.of(emptyList()), schedules = listOf(window))
        assertEquals(true, d is Decision.Block)
    }

    @Test
    fun outsideTheWindowTheAppFallsBackToNormalBlocking() {
        clock.now = monday10 + 8 * hour // 18:00
        val d = engine.onForegroundApp("com.a", blocklist, schedules = listOf(window)) as Decision.Block
        assertEquals(true, d.canContinue)
        assertEquals(false, d.scheduled)
    }

    @Test
    fun anActivePassDoesNotOpenAScheduledApp() {
        engine.grantPass("com.a", Mode.NORMAL, "Bored")
        assertEquals(Decision.Allow, engine.onForegroundApp("com.a", blocklist))
        assertEquals(true, engine.onForegroundApp("com.a", blocklist, schedules = listOf(window)) is Decision.Block)
    }

    @Test
    fun beastScheduleOutranksAFocusSession() {
        val beast = window.copy(mode = Mode.BEAST)
        val d = engine.onForegroundApp("com.a", blocklist, mode = Mode.FOCUS, schedules = listOf(beast)) as Decision.Block
        assertEquals(Mode.BEAST, d.mode)
    }

    @Test
    fun pauseSuspendsBlocksLimitsAndSchedules() {
        val limit = Limit(LimitKind.MINUTES, 1, null, setOf("com.b"))
        engine.recordStay("com.b", monday10 - 10 * min, monday10)
        assertEquals(true, engine.onForegroundApp("com.b", blocklist, limits = listOf(limit)) is Decision.Block)
        assertEquals(
            Decision.Allow,
            engine.onForegroundApp("com.b", blocklist, mode = Mode.FOCUS, limits = listOf(limit), schedules = listOf(window), paused = true),
        )
        assertEquals(
            Decision.Allow,
            engine.onForegroundApp("com.a", blocklist, schedules = listOf(window), paused = true),
        )
    }
}

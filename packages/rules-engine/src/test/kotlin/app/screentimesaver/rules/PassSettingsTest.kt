package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class PassSettingsTest {
    private val min = 60_000L
    private val chrome = "com.android.chrome"
    private val list = Blocklist.of(listOf(chrome))
    private val clock = FakeClock(1_000L)

    @Test
    fun defaultsAreFiveMinutesThreePerDayTenSecondCountdown() {
        val d = PassSettings()
        assertEquals(5, d.passMinutes)
        assertEquals(3, d.dailyCap)
        assertEquals(10, d.countdownSeconds)
    }

    @Test
    fun outOfRangeValuesAreClampedToSaneRanges() {
        assertEquals(PassSettings(1, 10, 0), PassSettings(passMinutes = 0, dailyCap = 99, countdownSeconds = -4).sanitized())
        assertEquals(PassSettings(30, 1, 60), PassSettings(passMinutes = 500, dailyCap = 0, countdownSeconds = 600).sanitized())
    }

    @Test
    fun passLengthSettingChangesHowLongAPassLasts() {
        val engine = RulesEngine(clock, settings = { PassSettings(passMinutes = 2) })
        assertEquals(Pass(chrome, 1_000L + 2 * min), engine.grantPass(chrome, Mode.NORMAL, "Bored"))
        clock.now += 2 * min - 1
        assertEquals(Decision.Allow, engine.onForegroundApp(chrome, list))
        clock.now += 1
        assertEquals(true, engine.onForegroundApp(chrome, list) is Decision.Block)
    }

    @Test
    fun dailyCapSettingChangesHowManyPassesAreAllowed() {
        val engine = RulesEngine(clock, settings = { PassSettings(dailyCap = 1) })
        engine.grantPass(chrome, Mode.NORMAL, "Work")
        assertNull(engine.grantPass(chrome, Mode.NORMAL, "Work"))
        clock.now += 10 * min
        assertEquals(false, (engine.onForegroundApp(chrome, list) as Decision.Block).canContinue)
    }

    @Test
    fun settingsAreReadLiveSoChangesApplyToTheNextBlock() {
        var s = PassSettings(dailyCap = 1)
        val engine = RulesEngine(clock, settings = { s })
        engine.grantPass(chrome, Mode.NORMAL, "Work")
        clock.now += 10 * min
        assertNull(engine.grantPass(chrome, Mode.NORMAL, "Work"))
        s = PassSettings(dailyCap = 2)
        assertEquals(true, engine.grantPass(chrome, Mode.NORMAL, "Work") != null)
    }

    @Test
    fun theEngineClampsAnInsaneProvidedSetting() {
        val engine = RulesEngine(clock, settings = { PassSettings(passMinutes = 9999) })
        assertEquals(Pass(chrome, 1_000L + 30 * min), engine.grantPass(chrome, Mode.NORMAL, "Bored"))
    }
}

package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals

class RulesEngineTest {
    @Test
    fun runsOnTheJvmWithoutAndroid() {
        assertEquals("rules-engine", RulesEngine.NAME)
    }
}

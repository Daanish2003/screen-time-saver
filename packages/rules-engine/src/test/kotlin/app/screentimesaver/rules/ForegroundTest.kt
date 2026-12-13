package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ForegroundTest {
    private val own = "app.screentimesaver"
    private val never: (String) -> Boolean = { false }

    @Test fun anotherAppSwitches() {
        val t = ForegroundTracker(own)
        assertEquals(ForegroundChange.Switch("chrome"), t.onWindowChange("chrome", false, never))
    }

    @Test fun sameAppSystemUiAndKeyboardAreIgnored() {
        val t = ForegroundTracker(own)
        t.begin("chrome", 1)
        assertEquals(ForegroundChange.Ignore, t.onWindowChange("chrome", false, never))
        assertEquals(ForegroundChange.Ignore, t.onWindowChange("com.android.systemui", false, never))
        assertEquals(ForegroundChange.Ignore, t.onWindowChange("ime", false) { it == "ime" })
    }

    @Test fun ownAppForgetsThePreviousAppUnlessItsOverlayIsUp() {
        val t = ForegroundTracker(own)
        assertEquals(ForegroundChange.Ignore, t.onWindowChange(own, false, never))
        t.begin("chrome", 1)
        assertEquals(ForegroundChange.Ignore, t.onWindowChange(own, true, never))
        assertEquals(ForegroundChange.OwnApp, t.onWindowChange(own, false, never))
    }

    // The first launch of a newly blocked app was missed: the app was already in front (so no window
    // event would ever arrive for it) when the Blocklist was mirrored.
    @Test fun rulesChangedReevaluatesTheAppInFront() {
        val t = ForegroundTracker(own)
        t.begin("chrome", 1)
        assertEquals("chrome", t.onRulesChanged())
        assertEquals(ForegroundChange.Ignore, t.onWindowChange("chrome", false, never))
    }

    @Test fun rulesChangedWithNothingInFrontDoesNothing() {
        val t = ForegroundTracker(own)
        assertNull(t.onRulesChanged())
        t.begin("chrome", 1)
        t.clear()
        assertNull(t.onRulesChanged())
        assertEquals(0, t.stayStart)
    }
}

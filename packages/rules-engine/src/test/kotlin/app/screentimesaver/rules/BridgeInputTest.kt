package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class BridgeInputTest {
    @Test
    fun acceptsRealPackageNames() {
        val pkgs = listOf("com.instagram.android", "org.mozilla.firefox_beta", "com.a1.b2")
        assertEquals(pkgs, BridgeInput.packages(pkgs))
    }

    @Test
    fun rejectsTheWholeListWhenOnePackageIsMalformed() {
        assertNull(BridgeInput.packages(listOf("com.ok.app", "bad,pkg")))
        assertNull(BridgeInput.packages(listOf("com.ok.app", "has space.x")))
        assertNull(BridgeInput.packages(listOf("com.ok.app", "line\nbreak.x")))
        assertNull(BridgeInput.packages(listOf("nodots")))
        assertNull(BridgeInput.packages(listOf("")))
        assertNull(BridgeInput.packages(listOf("a.".repeat(200) + "b")))
    }

    @Test
    fun linesMustParseAndMayNotCarryDelimiters() {
        val good = Limit(LimitKind.OPENS, 3, null, setOf("com.x.y")).toLine()
        assertEquals(listOf(good), BridgeInput.lines(listOf(good), Limit::parse))
        assertNull(BridgeInput.lines(listOf(good, "garbage"), Limit::parse))
        assertNull(BridgeInput.lines(listOf(good + "\n" + good), Limit::parse))
        assertNull(BridgeInput.lines(listOf(good + "\r"), Limit::parse))
    }

    @Test
    fun aRejectedListLeavesTheStoredListAlone() {
        val stored = listOf("com.keep.me")
        val incoming = BridgeInput.packages(listOf("com.ok.app", "evil\ninjected"))
        assertEquals(stored, incoming ?: stored)
    }

    @Test
    fun modeMustBeAKnownName() {
        assertEquals(Mode.BEAST, BridgeInput.mode("BEAST"))
        assertNull(BridgeInput.mode("beast"))
        assertNull(BridgeInput.mode("TURBO"))
    }

    @Test
    fun sessionModeRefusesNormalAndMinutesAreBounded() {
        assertEquals(Mode.FOCUS, BridgeInput.sessionMode("FOCUS"))
        assertNull(BridgeInput.sessionMode("NORMAL"))
        assertEquals(25, BridgeInput.sessionMinutes(25))
        assertNull(BridgeInput.sessionMinutes(0))
        assertNull(BridgeInput.sessionMinutes(-5))
        assertNull(BridgeInput.sessionMinutes(24 * 60 + 1))
    }

    @Test
    fun storageKeysAreShortAndPlain() {
        assertEquals("unprotected_gaps", BridgeInput.key("unprotected_gaps"))
        assertNull(BridgeInput.key(""))
        assertNull(BridgeInput.key("a b"))
        assertNull(BridgeInput.key("x".repeat(100)))
    }

    @Test
    fun storedValuesAreSizeCapped() {
        assertEquals("ok", BridgeInput.value("ok"))
        assertNull(BridgeInput.value("x".repeat(BridgeInput.MAX_VALUE_CHARS + 1)))
    }
}

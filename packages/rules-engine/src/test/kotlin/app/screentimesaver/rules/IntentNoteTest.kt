package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class IntentNoteTest {
    @Test fun `a skipped or blank note is no note`() {
        assertNull(IntentNote.sanitize(null))
        assertNull(IntentNote.sanitize("   \n "))
    }

    @Test fun `a note is trimmed and its newlines flattened`() {
        assertEquals("check the score", IntentNote.sanitize("  check\nthe\r\nscore "))
    }

    @Test fun `a long note is cut to the limit`() {
        assertEquals(IntentNote.MAX_CHARS, IntentNote.sanitize("x".repeat(500))!!.length)
    }

    @Test fun `the prompt reminds the owner what they planned`() {
        assertEquals("You planned: check the score", IntentNote.promptText("check the score"))
        assertEquals("Your Pass ended.", IntentNote.promptText(null))
    }

    @Test fun `an outcome carries the note through its wire line`() {
        val engine = RulesEngine(object : Clock { override fun nowMillis() = 7L })
        val e = engine.recordOutcome("com.x", Outcome.CONTINUED, "Bored", "check the score")
        assertEquals("check the score", e.note)
        assertEquals(e, BlockEvent.parse(e.toLine()))
    }

    @Test fun `an event without a note keeps its old wire line`() {
        val e = BlockEvent("com.x", 7L, Outcome.CONTINUED, "Bored")
        assertEquals("""{"v":1,"at":7,"pkg":"com.x","outcome":"CONTINUED","reason":"Bored"}""", e.toLine())
    }
}

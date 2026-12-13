package app.screentimesaver.rules

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Parses the golden lines shared with the TypeScript tests (apps/native/lib/wire.test.ts). */
class WireTest {
    private val fixtures = File("../wire-fixtures/wire.tsv").readLines()
        .filter { it.isNotBlank() && !it.startsWith("#") }
        .map { it.split('\t').also { p -> assertEquals(3, p.size, it) } }

    @Test fun everyGoldenLineParsesToTheCanonicalLine() {
        assertTrue(fixtures.size > 40)
        for ((kind, input, canonical) in fixtures) {
            val expected = if (canonical == "-") null else canonical
            assertEquals(expected, Wire.normalize(kind, input), "$kind: $input")
        }
    }

    @Test fun everyKindHasFixtures() {
        assertEquals(Wire.codecs.keys, fixtures.map { it[0] }.toSet())
    }

    @Test fun writersEmitOnlyTheCurrentVersion() {
        val e = BlockEvent("com.x", 5, Outcome.CONTINUED, "Bored")
        assertEquals("""{"v":1,"at":5,"pkg":"com.x","outcome":"CONTINUED","reason":"Bored"}""", e.toLine())
        assertEquals(e, BlockEvent.parse(e.toLine()))
    }

    @Test fun controlCharactersRoundTrip() {
        val e = BlockEvent("com.x", 5, Outcome.CONTINUED, "a\nb\u0001\"\\")
        assertEquals(e, BlockEvent.parse(e.toLine()))
    }

    @Test fun trailingGarbageIsRejected() {
        assertNull(BlockEvent.parse("""{"v":1,"at":5,"pkg":"p","outcome":"WENT_BACK"} x"""))
    }
}

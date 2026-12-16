package app.screentimesaver.rules

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SitesTest {
    @Test
    fun aSiteCoversItsDomainAndEverySubdomain() {
        assertTrue(Sites.matches("reddit.com", "reddit.com"))
        assertTrue(Sites.matches("reddit.com", "old.reddit.com"))
        assertTrue(Sites.matches("reddit.com", "a.b.reddit.com"))
    }

    @Test
    fun lookalikeDomainsDoNotMatch() {
        assertFalse(Sites.matches("reddit.com", "notreddit.com"))
        assertFalse(Sites.matches("reddit.com", "reddit.com.evil.io"))
        assertFalse(Sites.matches("reddit.com", "reddit.co"))
        assertFalse(Sites.matches("old.reddit.com", "reddit.com"))
    }

    @Test
    fun matchingIgnoresCaseAndATrailingDotOnTheHost() {
        assertTrue(Sites.matches("reddit.com", "WWW.Reddit.COM."))
    }

    @Test
    fun anyOfTheSitesMayMatch() {
        val sites = setOf("reddit.com", "x.com")
        assertTrue(Sites.matchesAny(sites, "mobile.x.com"))
        assertFalse(Sites.matchesAny(sites, "max.com"))
        assertFalse(Sites.matchesAny(emptySet(), "reddit.com"))
    }

    @Test
    fun typedOrPastedInputIsReducedToTheDomain() {
        assertEquals("reddit.com", Sites.normalize("reddit.com"))
        assertEquals("reddit.com", Sites.normalize("  Reddit.com "))
        assertEquals("reddit.com", Sites.normalize("https://www.reddit.com/r/kotlin?x=1#y"))
        assertEquals("old.reddit.com", Sites.normalize("http://old.reddit.com:8080/"))
        assertEquals("reddit.com", Sites.normalize("www.reddit.com"))
        assertEquals("reddit.com", Sites.normalize("user@reddit.com/path"))
    }

    @Test
    fun inputThatIsNotADomainIsRefused() {
        assertNull(Sites.normalize(""))
        assertNull(Sites.normalize("localhost"))
        assertNull(Sites.normalize("*.reddit.com"))
        assertNull(Sites.normalize("red dit.com"))
        assertNull(Sites.normalize("reddit..com"))
        assertNull(Sites.normalize("-bad.com"))
        assertNull(Sites.normalize("a.b\nc.com"))
        assertNull(Sites.normalize("192.168.0.1"))
        assertNull(Sites.normalize("reddit.123"))
    }

    @Test
    fun theBridgeAcceptsOnlyCleanDomains() {
        assertEquals(listOf("reddit.com", "x.com"), BridgeInput.sites(listOf("reddit.com", "x.com")))
        assertNull(BridgeInput.sites(listOf("reddit.com", "https://x.com")))
        assertNull(BridgeInput.sites(listOf("reddit.com\nevil.com")))
        assertNull(BridgeInput.sites(List(BridgeInput.MAX_LINES + 1) { "a$it.com" }))
    }

    @Test
    fun overlappingSitesPickTheMostSpecificWhateverTheSetOrder() {
        val a = linkedSetOf("reddit.com", "old.reddit.com")
        val b = linkedSetOf("old.reddit.com", "reddit.com")
        assertEquals("old.reddit.com", Sites.siteOf(a, "www.old.reddit.com"))
        assertEquals("old.reddit.com", Sites.siteOf(b, "www.old.reddit.com"))
        assertEquals("reddit.com", Sites.siteOf(a, "new.reddit.com"))
        assertEquals("reddit.com", Sites.siteOf(b, "reddit.com"))
    }

    @Test
    fun normalizeMatchesTheSharedVectors() {
        val rows = File("../wire-fixtures/sites-normalize.tsv").readLines().filter { !it.startsWith("#") && it.contains('\t') }
        assertTrue(rows.size > 10)
        for (row in rows) {
            val (input, expected) = row.split('\t')
            assertEquals(expected.takeIf { it != "NULL" }, Sites.normalize(input), "input '$input'")
        }
    }
}

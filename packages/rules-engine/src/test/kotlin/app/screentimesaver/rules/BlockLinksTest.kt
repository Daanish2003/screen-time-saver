package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals

class BlockLinksTest {
    @Test fun urgeLinkPrefillsTheBlockedApp() {
        assertEquals("stillquest://urge?pkg=com.instagram.android", BlockLinks.urge("com.instagram.android"))
    }

    @Test fun urgeLinkEncodesUnsafeCharacters() {
        assertEquals("stillquest://urge?pkg=a%20b%26c", BlockLinks.urge("a b&c"))
    }

    @Test fun urgeLinkForASiteCarriesTheDomain() {
        assertEquals("stillquest://urge?site=reddit.com", BlockLinks.urgeSite("reddit.com"))
    }

    @Test fun starterLinkOpensTheNextDueHabit() {
        assertEquals("stillquest://habit/next", BlockLinks.STARTER)
    }

    @Test fun labelsAreStable() {
        assertEquals("Log this urge", BlockLinks.LOG_URGE_LABEL)
        assertEquals("Do my Starter version", BlockLinks.STARTER_LABEL)
    }
}

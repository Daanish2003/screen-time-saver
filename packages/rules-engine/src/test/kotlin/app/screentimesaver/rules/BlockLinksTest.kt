package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals

class BlockLinksTest {
    @Test fun urgeLinkPrefillsTheBlockedApp() {
        assertEquals("levelup://urge?pkg=com.instagram.android", BlockLinks.urge("com.instagram.android"))
    }

    @Test fun urgeLinkEncodesUnsafeCharacters() {
        assertEquals("levelup://urge?pkg=a%20b%26c", BlockLinks.urge("a b&c"))
    }

    @Test fun starterLinkOpensTheNextDueHabit() {
        assertEquals("levelup://habit/next", BlockLinks.STARTER)
    }

    @Test fun labelsAreStable() {
        assertEquals("Log this urge", BlockLinks.LOG_URGE_LABEL)
        assertEquals("Do my Starter version", BlockLinks.STARTER_LABEL)
    }
}

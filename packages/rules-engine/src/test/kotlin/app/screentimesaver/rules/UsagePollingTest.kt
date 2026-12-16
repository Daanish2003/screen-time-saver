package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ForegroundResolverTest {
    private fun fg(t: Long, pkg: String) = UsageEvent(t, pkg, UsageEvent.Kind.FOREGROUND)
    private fun bg(t: Long, pkg: String) = UsageEvent(t, pkg, UsageEvent.Kind.BACKGROUND)

    @Test fun nothingSeenYetMeansNoForegroundApp() {
        assertNull(ForegroundResolver().current)
    }

    @Test fun lastAppToComeForwardIsInFront() {
        val r = ForegroundResolver()
        r.feed(listOf(fg(1, "chrome"), bg(2, "chrome"), fg(2, "maps")))
        assertEquals("maps", r.current)
    }

    @Test fun leavingTheAppInFrontLeavesNoneUntilAnotherComesForward() {
        val r = ForegroundResolver()
        r.feed(listOf(fg(1, "chrome")))
        r.feed(listOf(bg(5, "chrome")))
        assertNull(r.current)
        r.feed(listOf(fg(9, "chrome")))
        assertEquals("chrome", r.current)
    }

    @Test fun lateBackgroundEventOfAnOlderAppIsIgnored() {
        val r = ForegroundResolver()
        r.feed(listOf(fg(1, "chrome"), fg(3, "maps"), bg(3, "chrome")))
        assertEquals("maps", r.current)
    }

    @Test fun eventsAreOrderedByTimeEvenIfDeliveredOutOfOrder() {
        val r = ForegroundResolver()
        r.feed(listOf(fg(5, "maps"), fg(1, "chrome")))
        assertEquals("maps", r.current)
    }

    @Test fun otherEventKindsAreIgnored() {
        val r = ForegroundResolver()
        r.feed(listOf(fg(1, "chrome"), UsageEvent(2, "x", UsageEvent.Kind.OTHER)))
        assertEquals("chrome", r.current)
    }

    @Test fun nextQueryStartsAtTheLastEventSeen() {
        val r = ForegroundResolver()
        assertEquals(1_000_000L - ForegroundResolver.INITIAL_LOOKBACK_MS, r.queryFrom(1_000_000L))
        r.feed(listOf(fg(5_000, "chrome")))
        assertEquals(5_000L, r.queryFrom(6_000L))
    }
}

class BlockingStatusTest {
    @Test fun onWhenBothPermissionsAreGrantedAndServiceRuns() {
        assertEquals(BlockingStatus.On, BlockingStatus.of(usageAccess = true, overlay = true, running = true))
    }

    @Test fun missingUsageAccessIsReportedFirst() {
        assertEquals(BlockingStatus.Off(BlockingStatus.Fix.USAGE_ACCESS), BlockingStatus.of(false, false, true))
    }

    @Test fun missingOverlayNeedsTheOverlaySetting() {
        assertEquals(BlockingStatus.Off(BlockingStatus.Fix.OVERLAY), BlockingStatus.of(true, false, true))
    }

    @Test fun permissionsOkButStoppedNeedsOneTapRestart() {
        assertEquals(BlockingStatus.Off(BlockingStatus.Fix.RESTART), BlockingStatus.of(true, true, false))
    }

    @Test fun siteVpnOffWhileOwnerWantsItNeedsTheVpnFix() {
        assertEquals(
            BlockingStatus.Off(BlockingStatus.Fix.SITE_VPN),
            BlockingStatus.of(usageAccess = true, overlay = true, running = true, siteVpnOk = false),
        )
    }

    @Test fun permissionFixesComeBeforeTheVpnFix() {
        assertEquals(BlockingStatus.Off(BlockingStatus.Fix.RESTART), BlockingStatus.of(true, true, false, siteVpnOk = false))
    }
}

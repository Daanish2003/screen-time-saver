package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class GapsTest {
    @Test
    fun aFreshHeartbeatOrNoHeartbeatMeansNoGap() {
        assertNull(Gaps.detect(null, 1_000_000))
        assertNull(Gaps.detect(1_000_000 - 30_000, 1_000_000))
        assertNull(Gaps.detect(1_000_000 - Gaps.STALE_MILLIS, 1_000_000))
    }

    @Test
    fun anOldHeartbeatWhenTheServiceComesBackIsAGapFromTheLastHeartbeat() {
        assertEquals(Gap(100_000, 1_000_000), Gaps.detect(100_000, 1_000_000))
    }

    @Test
    fun theSameOutageSeenAgainReplacesItsGap() {
        val a = Gaps.merge(emptyList(), Gap(100, 200))
        val b = Gaps.merge(a, Gap(100, 300))
        assertEquals(listOf(Gap(100, 300)), b)
        assertEquals(listOf(Gap(50, 60), Gap(100, 300)), Gaps.merge(b, Gap(50, 60)))
    }

    @Test
    fun gapsRoundTripThroughTheSharedJson() {
        val gaps = listOf(Gap(1, 2), Gap(30, 40))
        assertEquals(gaps, Gaps.parse(Gaps.toJson(gaps)))
        assertEquals("[]", Gaps.toJson(emptyList()))
        assertEquals(emptyList(), Gaps.parse(null))
        assertEquals(emptyList(), Gaps.parse("garbage"))
    }
}

package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class WidgetTest {
    private val hour = 3_600_000L
    private val minute = 60_000L

    @Test fun formatsTimeShortAndReadable() {
        assertEquals("0m", WidgetSummary.formatTime(0))
        assertEquals("0m", WidgetSummary.formatTime(29_999))
        assertEquals("1m", WidgetSummary.formatTime(30_000))
        assertEquals("45m", WidgetSummary.formatTime(45 * minute))
        assertEquals("1h 05m", WidgetSummary.formatTime(hour + 5 * minute))
        assertEquals("3h 00m", WidgetSummary.formatTime(3 * hour))
        assertEquals("0m", WidgetSummary.formatTime(-5))
    }

    @Test fun aServiceStayAddsToTodayWhenTheSummaryIsFromToday() {
        val noon = 12 * hour
        val s = WidgetSummary(streak = 3, level = 2, todayMs = 10 * minute, atMillis = noon)
        val next = s.withStay(noon + hour, noon + hour + 5 * minute, offsetMillis = 0)
        assertEquals(15 * minute, next.todayMs)
        assertEquals(3, next.streak)
        assertEquals(noon + hour + 5 * minute, next.atMillis)
    }

    @Test fun aNewDayStartsFromTheStayAlone() {
        val s = WidgetSummary(3, 2, 50 * minute, atMillis = 23 * hour)
        val next = s.withStay(25 * hour, 25 * hour + 2 * minute, offsetMillis = 0)
        assertEquals(2 * minute, next.todayMs)
    }

    @Test fun theLocalOffsetDecidesWhereTheDayEnds() {
        // 23:30 UTC is already the next day at UTC+1, so the earlier summary (22:30 UTC = 23:30 local) is yesterday.
        val s = WidgetSummary(1, 1, 40 * minute, atMillis = 22 * hour + 30 * minute)
        val next = s.withStay(23 * hour + 30 * minute, 23 * hour + 40 * minute, offsetMillis = hour)
        assertEquals(10 * minute, next.todayMs)
    }

    @Test fun todayResetsAfterMidnightWithoutNewUsage() {
        val s = WidgetSummary(1, 1, 30 * minute, atMillis = 20 * hour)
        assertEquals(30 * minute, s.todayAt(23 * hour, 0))
        assertEquals(0L, s.todayAt(25 * hour, 0))
    }

    @Test fun stayEndingBeforeItStartedChangesNothing() {
        val s = WidgetSummary(1, 1, minute, 100)
        assertEquals(s, s.withStay(500, 500, 0))
    }

    @Test fun emptyWidgetHasZeros() {
        assertEquals(WidgetSummary(0, 1, 0, 0), WidgetSummary.EMPTY)
        assertNull(Wire.widget.parse(""))
    }
}

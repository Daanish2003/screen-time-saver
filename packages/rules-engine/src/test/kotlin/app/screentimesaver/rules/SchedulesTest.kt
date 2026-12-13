package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SchedulesTest {
    private val min = 60_000L
    private val hour = 60 * min
    private val day = 24 * hour

    // 2024-01-01 (epoch day 19723) is a Monday. All times are UTC via FakeClock.
    private val monday = 19_723L * day
    private fun at(dayOffset: Int, h: Int, m: Int = 0) = monday + dayOffset * day + h * hour + m * min
    private val clock = FakeClock(monday)
    private val social = setOf("com.instagram.android", "com.twitter.android")

    private fun hm(s: String) = s.substringBefore(':').toInt() * 60 + s.substringAfter(':').toInt()

    private fun schedule(
        days: Set<Int> = setOf(1, 2, 3, 4, 5),
        start: String = "09:00",
        end: String = "17:00",
        mode: Mode = Mode.FOCUS,
        pkgs: Set<String> = social,
        enabled: Boolean = true,
        id: String = "s",
    ) = Schedule(id, enabled, mode, days, hm(start), hm(end), pkgs)

    private fun modeAt(schedules: List<Schedule>, pkg: String, millis: Long): Mode? {
        clock.now = millis
        return Schedules.modeFor(clock, schedules, pkg)
    }

    @Test
    fun blocksOnlyInsideItsDaysAndTimeRange() {
        val s = listOf(schedule())
        assertEquals(Mode.FOCUS, modeAt(s, "com.instagram.android", at(0, 9)))
        assertEquals(Mode.FOCUS, modeAt(s, "com.instagram.android", at(0, 16, 59)))
        assertNull(modeAt(s, "com.instagram.android", at(0, 17)))
        assertNull(modeAt(s, "com.instagram.android", at(0, 8, 59)))
        assertNull(modeAt(s, "com.instagram.android", at(5, 10))) // Saturday
    }

    @Test
    fun onlyTargetedAppsAreCovered() {
        assertNull(modeAt(listOf(schedule()), "com.android.chrome", at(0, 10)))
    }

    @Test
    fun overnightRangeRunsPastMidnightIntoTheNextDay() {
        val s = listOf(schedule(days = setOf(5), start = "22:00", end = "07:00")) // Friday night
        assertNull(modeAt(s, "com.instagram.android", at(4, 21, 59)))
        assertEquals(Mode.FOCUS, modeAt(s, "com.instagram.android", at(4, 22)))
        assertEquals(Mode.FOCUS, modeAt(s, "com.instagram.android", at(5, 6, 59))) // Saturday morning
        assertNull(modeAt(s, "com.instagram.android", at(5, 7)))
        // Saturday night is not selected, and Friday morning is before the Friday window.
        assertNull(modeAt(s, "com.instagram.android", at(5, 23)))
        assertNull(modeAt(s, "com.instagram.android", at(4, 6)))
    }

    @Test
    fun overnightRangeFromSundayWrapsToMonday() {
        val s = listOf(schedule(days = setOf(7), start = "23:00", end = "06:00"))
        assertEquals(Mode.FOCUS, modeAt(s, "com.instagram.android", at(7, 2))) // Monday 02:00
    }

    @Test
    fun overlappingSchedulesBlockTheUnionAndBeastWins() {
        val a = schedule(id = "a", start = "09:00", end = "12:00", pkgs = setOf("com.a"))
        val b = schedule(id = "b", start = "11:00", end = "14:00", pkgs = setOf("com.a", "com.b"), mode = Mode.BEAST)
        val all = listOf(a, b)
        assertEquals(Mode.FOCUS, modeAt(all, "com.a", at(0, 10)))
        assertEquals(Mode.BEAST, modeAt(all, "com.a", at(0, 11, 30)))
        assertEquals(Mode.BEAST, modeAt(all, "com.a", at(0, 13)))
        assertNull(modeAt(all, "com.b", at(0, 10)))
        assertEquals(Mode.BEAST, modeAt(all, "com.b", at(0, 13)))
        clock.now = at(0, 11, 30)
        assertEquals(listOf("a", "b"), Schedules.activeIds(clock, all))
        clock.now = at(0, 13)
        assertEquals(listOf("b"), Schedules.activeIds(clock, all))
    }

    @Test
    fun switchedOffSchedulesNeverBlock() {
        assertNull(modeAt(listOf(schedule(enabled = false)), "com.instagram.android", at(0, 10)))
        assertEquals(emptyList(), Schedules.activeIds(clock, listOf(schedule(enabled = false))))
    }

    @Test
    fun nextChangeIsTheNextWindowStartOrEnd() {
        val s = listOf(schedule())
        clock.now = at(0, 8)
        assertEquals(at(0, 9), Schedules.nextChange(clock, s))
        clock.now = at(0, 9)
        assertEquals(at(0, 17), Schedules.nextChange(clock, s))
        clock.now = at(4, 17) // Friday after the window: next is Monday 09:00
        assertEquals(at(7, 9), Schedules.nextChange(clock, s))
        assertNull(Schedules.nextChange(clock, emptyList()))
        assertNull(Schedules.nextChange(clock, listOf(schedule(enabled = false))))
    }

    @Test
    fun nextChangeFindsTheOvernightEnd() {
        val s = listOf(schedule(days = setOf(5), start = "22:00", end = "07:00"))
        clock.now = at(5, 1)
        assertEquals(at(5, 7), Schedules.nextChange(clock, s))
    }

    @Test
    fun aScheduleRoundTripsThroughItsMirrorLine() {
        val s = schedule(days = setOf(1, 3), start = "22:00", end = "07:30", mode = Mode.BEAST)
        assertEquals(s, Schedule.parse(s.toLine()))
        assertEquals(s.copy(enabled = false), Schedule.parse(s.copy(enabled = false).toLine()))
    }

    @Test
    fun badLinesAreRejected() {
        assertNull(Schedule.parse(""))
        assertNull(Schedule.parse("s 1 NORMAL 12345 540 1020 com.a"))
        assertNull(Schedule.parse("s 1 FOCUS 12345 540 540 com.a")) // empty range
        assertNull(Schedule.parse("s 1 FOCUS 89 540 1020 com.a")) // no valid day
        assertNull(Schedule.parse("s 1 FOCUS 12345 540 1020 ")) // no apps
        assertTrue(Schedule.parse("s 1 FOCUS 12345 540 1020 com.a") != null)
    }

    @Test
    fun beastScheduleIsDetected() {
        clock.now = at(0, 10)
        assertFalse(Schedules.beastActive(clock, listOf(schedule())))
        assertTrue(Schedules.beastActive(clock, listOf(schedule(mode = Mode.BEAST))))
    }
}

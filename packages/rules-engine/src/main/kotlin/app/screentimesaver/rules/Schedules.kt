package app.screentimesaver.rules

/**
 * A recurring window that blocks [packages] (one app, or a Group's members) on [days] (ISO 1 = Monday
 * .. 7 = Sunday) from [startMinute] to [endMinute] (minutes since local midnight). When the end is
 * earlier than the start the window runs overnight and belongs to the day it starts on. [mode] is
 * FOCUS or BEAST: the Schedule runs as that kind of session (no Passes; Beast Mode is stricter).
 */
data class Schedule(
    val id: String,
    val enabled: Boolean,
    val mode: Mode,
    val days: Set<Int>,
    val startMinute: Int,
    val endMinute: Int,
    val packages: Set<String>,
) {
    /** Mirror line: "id enabled(0|1) MODE days start end pkg,pkg" with days as digits, e.g. 12345. */
    fun toLine(): String =
        "$id ${if (enabled) 1 else 0} $mode ${days.sorted().joinToString("")} $startMinute $endMinute ${packages.sorted().joinToString(",")}"

    companion object {
        fun parse(line: String): Schedule? {
            val p = line.trim().split(' ')
            if (p.size != 7) return null
            val mode = Mode.entries.firstOrNull { it.name == p[2] && it != Mode.NORMAL } ?: return null
            val days = p[3].mapNotNull { it.digitToIntOrNull()?.takeIf { d -> d in 1..7 } }.toSet()
            if (days.isEmpty()) return null
            val start = p[4].toIntOrNull()?.takeIf { it in 0..1439 } ?: return null
            val end = p[5].toIntOrNull()?.takeIf { it in 0..1439 && it != start } ?: return null
            val pkgs = p[6].split(',').filter { it.isNotBlank() }.toSet()
            if (pkgs.isEmpty()) return null
            return Schedule(p[0], p[1] == "1", mode, days, start, end, pkgs)
        }
    }
}

/** Schedule rules over an injected clock: which are active, what they block, and when that next changes. */
object Schedules {
    private const val MIN = 60_000L

    private fun active(clock: Clock, s: Schedule, millis: Long): Boolean {
        if (!s.enabled) return false
        val minute = clock.minuteOfDay(millis)
        val day = clock.dayOf(millis)
        return if (s.startMinute < s.endMinute) {
            clock.weekdayOfDay(day) in s.days && minute >= s.startMinute && minute < s.endMinute
        } else {
            (clock.weekdayOfDay(day) in s.days && minute >= s.startMinute) ||
                (clock.weekdayOfDay(day - 1) in s.days && minute < s.endMinute)
        }
    }

    /** Ids of the Schedules whose window is open now, in list order. */
    fun activeIds(clock: Clock, schedules: List<Schedule>): List<String> {
        val now = clock.nowMillis()
        return schedules.filter { active(clock, it, now) }.map { it.id }
    }

    /** The strongest mode of any open Schedule covering [pkg] (BEAST over FOCUS), or null if none. */
    fun modeFor(clock: Clock, schedules: List<Schedule>, pkg: String): Mode? {
        val now = clock.nowMillis()
        val modes = schedules.filter { pkg in it.packages && active(clock, it, now) }.map { it.mode }
        return if (modes.isEmpty()) null else stronger(modes.first(), *modes.toTypedArray())
    }

    /** The strongest mode of any open Schedule, whatever app it covers. */
    fun modeNow(clock: Clock, schedules: List<Schedule>): Mode {
        val now = clock.nowMillis()
        return stronger(null, *schedules.filter { active(clock, it, now) }.map { it.mode }.toTypedArray())
    }

    fun beastActive(clock: Clock, schedules: List<Schedule>): Boolean {
        val now = clock.nowMillis()
        return schedules.any { it.mode == Mode.BEAST && active(clock, it, now) }
    }

    /** The strongest of the modes: BEAST over FOCUS over NORMAL. */
    fun stronger(first: Mode?, vararg rest: Mode?): Mode {
        val order = listOf(Mode.NORMAL, Mode.FOCUS, Mode.BEAST)
        return (listOf(first) + rest.toList()).filterNotNull().maxByOrNull { order.indexOf(it) } ?: Mode.NORMAL
    }

    /** The next moment any window opens or closes after now (within 8 days), or null with no enabled Schedule. */
    fun nextChange(clock: Clock, schedules: List<Schedule>): Long? {
        val now = clock.nowMillis()
        val today = clock.dayOf(now)
        var best: Long? = null
        for (s in schedules.filter { it.enabled }) {
            for (offset in -1L..8L) {
                val day = today + offset
                if (clock.weekdayOfDay(day) !in s.days) continue
                val endDay = if (s.endMinute < s.startMinute) day + 1 else day
                for (t in listOf(clock.dayStart(day) + s.startMinute * MIN, clock.dayStart(endDay) + s.endMinute * MIN)) {
                    if (t > now && (best == null || t < best)) best = t
                }
            }
        }
        return best
    }
}

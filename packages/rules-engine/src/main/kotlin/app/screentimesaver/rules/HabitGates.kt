package app.screentimesaver.rules

/**
 * A Habit gate (SPEC-v3 section 6): [packages] are locked, like a Schedule that is always open,
 * until Habit [habitId] is done today. The app computes "done today" and mirrors it as
 * [clearedUntilMillis], the next local midnight when the Habit is logged (null when it is not), so
 * the gate comes back at midnight even if the app never runs again.
 */
data class HabitGate(
    val habitId: String,
    val packages: Set<String>,
    val clearedUntilMillis: Long? = null,
) {
    /** Mirror line (versioned JSON, see [Wire]). */
    fun toLine(): String = Wire.habitGate.encode(this)

    companion object {
        fun parse(line: String): HabitGate? = Wire.habitGate.parse(line)
    }
}

object HabitGates {
    /** True while a gate on [pkg] is locked: its Habit is not done today. */
    fun locked(clock: Clock, gates: List<HabitGate>, pkg: String): Boolean {
        val now = clock.nowMillis()
        return gates.any { pkg in it.packages && (it.clearedUntilMillis == null || now >= it.clearedUntilMillis) }
    }

    /** The next moment a cleared gate locks again, or null when none is cleared. */
    fun nextChange(clock: Clock, gates: List<HabitGate>): Long? {
        val now = clock.nowMillis()
        return gates.mapNotNull { it.clearedUntilMillis }.filter { it > now }.minOrNull()
    }
}

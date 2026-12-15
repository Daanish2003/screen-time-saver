package app.screentimesaver.rules

/** One half of a breath. */
enum class BreathPhase { INHALE, EXHALE }

/**
 * The breathing step on the block screen. It replaces the plain wait: Continue (and the reason chips)
 * become available once [totalSeconds] have passed, while the companion breathes in and out. Pure and clock free;
 * the caller passes the elapsed time.
 */
class BreathingStep(totalSeconds: Int) {
    val totalMillis: Long = totalSeconds.coerceAtLeast(0) * 1000L

    fun isDone(elapsedMillis: Long): Boolean = elapsedMillis >= totalMillis

    /** Whole seconds left, rounded up; 0 once done. */
    fun secondsLeft(elapsedMillis: Long): Int {
        val left = (totalMillis - elapsedMillis.coerceAtLeast(0)).coerceAtLeast(0)
        return ((left + 999) / 1000).toInt()
    }

    fun phaseAt(elapsedMillis: Long): BreathPhase =
        if ((elapsedMillis.coerceAtLeast(0) / PHASE_MILLIS) % 2 == 0L) BreathPhase.INHALE else BreathPhase.EXHALE

    /** 0 (empty) to 1 (full) lung fill; a linear ramp within each phase. */
    fun fillAt(elapsedMillis: Long): Float {
        val within = (elapsedMillis.coerceAtLeast(0) % PHASE_MILLIS).toFloat() / PHASE_MILLIS
        return if (phaseAt(elapsedMillis) == BreathPhase.INHALE) within else 1f - within
    }

    /** Calm line shown while waiting, then the question that brings up the reason chips. */
    fun instruction(elapsedMillis: Long): String =
        if (isDone(elapsedMillis)) "Why are you opening it?"
        else if (phaseAt(elapsedMillis) == BreathPhase.INHALE) "Breathe in..." else "Breathe out..."

    companion object {
        const val PHASE_MILLIS = 4000L
    }
}

/** Copy for the block screen, kept here so it is tested and in one place. */
object BlockCopy {
    const val NEVER_BLOCKED = "Payment, banking and phone apps are never blocked"
    const val CALM = "Take a breath. You can go back, or continue if it really matters."

    /** A Habit gate allows no Pass and no Continue, so the copy must not offer one. */
    const val GATED = "Do your Habit to open this app. Go back, or start with your Starter version."

    /** The streak at stake: what going on may cost, or an invitation when there is none yet. */
    fun streakAtStake(streak: Int): String = when {
        streak <= 0 -> "Start a streak today"
        streak == 1 -> "1 day streak at stake"
        else -> "$streak day streak at stake"
    }
}

package app.screentimesaver.rules

/** Tunable Pass rules from Settings. Defaults: 5-minute Pass, 3 per app per day, 10-second countdown. */
data class PassSettings(
    val passMinutes: Int = 5,
    val dailyCap: Int = 3,
    val countdownSeconds: Int = 10,
) {
    /** The same settings with every value forced into its sane range. */
    fun sanitized() = PassSettings(
        passMinutes.coerceIn(MIN_PASS_MINUTES, MAX_PASS_MINUTES),
        dailyCap.coerceIn(MIN_DAILY_CAP, MAX_DAILY_CAP),
        countdownSeconds.coerceIn(MIN_COUNTDOWN, MAX_COUNTDOWN),
    )

    companion object {
        const val MIN_PASS_MINUTES = 1
        const val MAX_PASS_MINUTES = 30
        const val MIN_DAILY_CAP = 1
        const val MAX_DAILY_CAP = 10
        const val MIN_COUNTDOWN = 0
        const val MAX_COUNTDOWN = 60
    }
}

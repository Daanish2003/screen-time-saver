package app.screentimesaver.rules

/**
 * What the home screen widget shows: Streak, Level and today's total foreground time. The app mirrors it
 * (`Wire.widget`); the service nudges `todayMs` forward as Stays end so the widget stays live with the app closed.
 */
data class WidgetSummary(val streak: Int, val level: Int, val todayMs: Long, val atMillis: Long) {
    /** This summary plus one finished Stay; a new local day restarts today's total from the Stay alone. */
    fun withStay(startMillis: Long, endMillis: Long, offsetMillis: Long): WidgetSummary {
        if (endMillis <= startMillis) return this
        val sameDay = localDay(atMillis, offsetMillis) == localDay(endMillis, offsetMillis)
        val base = if (sameDay) todayMs else 0L
        return copy(todayMs = base + (endMillis - startMillis), atMillis = endMillis)
    }

    /** Today's time as of [now]: zero once the local day has rolled over since this summary was written. */
    fun todayAt(now: Long, offsetMillis: Long): Long =
        if (localDay(atMillis, offsetMillis) == localDay(now, offsetMillis)) todayMs else 0L

    companion object {
        val EMPTY = WidgetSummary(0, 1, 0, 0)
        private const val DAY = 86_400_000L

        private fun localDay(millis: Long, offsetMillis: Long) = Math.floorDiv(millis + offsetMillis, DAY)

        /** "45m" or "1h 05m", rounded to the nearest minute. */
        fun formatTime(ms: Long): String {
            val total = (maxOf(ms, 0L) + 30_000L) / 60_000L
            val h = total / 60
            val m = total % 60
            return if (h == 0L) "${m}m" else "${h}h ${m.toString().padStart(2, '0')}m"
        }
    }
}

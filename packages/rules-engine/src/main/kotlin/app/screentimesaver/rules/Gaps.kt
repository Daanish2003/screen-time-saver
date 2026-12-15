package app.screentimesaver.rules

/** An Unprotected gap: from the last Heartbeat to the moment blocking was seen to be back (or still off). */
data class Gap(val start: Long, val end: Long, val kind: String? = null) {
    companion object {
        /** A gap from Payment mode: blocking was paused on purpose, not lost. */
        const val PAYMENT = "payment"
    }
}

/**
 * Gap bookkeeping for the service side, mirroring the app's GapStore (same JSON in the key/value store:
 * `[{"start":1,"end":2}]`). Plain Kotlin so it runs on the JVM.
 */
object Gaps {
    /** The Heartbeat beats every 30 s, so more than this since the last one means blocking was off. */
    const val STALE_MILLIS = 90_000L

    /** The gap to record when the service (re)connects at [now], or null when the Heartbeat is fresh or never ran. */
    fun detect(lastHeartbeat: Long?, now: Long, staleMillis: Long = STALE_MILLIS): Gap? {
        if (lastHeartbeat == null || now - lastHeartbeat <= staleMillis) return null
        return Gap(lastHeartbeat, now)
    }

    /** Inserts [gap], replacing one with the same start (the same outage seen again), sorted by start. */
    fun merge(existing: List<Gap>, gap: Gap): List<Gap> =
        (existing.filter { it.start != gap.start } + gap).sortedBy { it.start }

    fun toJson(gaps: List<Gap>): String =
        gaps.joinToString(",", "[", "]") {
            val kind = it.kind?.let { k -> ""","kind":"$k"""" } ?: ""
            """{"start":${it.start},"end":${it.end}$kind}"""
        }

    fun parse(json: String?): List<Gap> {
        if (json == null) return emptyList()
        val re = Regex(""""start"\s*:\s*(-?\d+)\s*,\s*"end"\s*:\s*(-?\d+)(?:\s*,\s*"kind"\s*:\s*"(\w+)")?""")
        return re.findAll(json).map { Gap(it.groupValues[1].toLong(), it.groupValues[2].toLong(), it.groupValues[3].ifEmpty { null }) }.toList()
    }
}

package app.screentimesaver.rules

/** How a Focus Session ended. */
enum class SessionOutcome { COMPLETED, ENDED_EARLY, EMERGENCY_EXIT }

/** A running timed session: [mode] is FOCUS or BEAST. */
data class FocusSession(val mode: Mode, val startMillis: Long, val plannedMillis: Long) {
    val endMillis: Long get() = startMillis + plannedMillis

    fun toLine(): String = "$mode $startMillis $plannedMillis"

    companion object {
        fun parse(line: String): FocusSession? {
            val p = line.trim().split(' ')
            if (p.size != 3) return null
            val mode = Mode.entries.firstOrNull { it.name == p[0] && it != Mode.NORMAL } ?: return null
            return FocusSession(mode, p[1].toLongOrNull() ?: return null, p[2].toLongOrNull() ?: return null)
        }
    }
}

/** A finished session; queued for the app to move into SQLite. */
data class SessionRecord(
    val mode: Mode,
    val startMillis: Long,
    val plannedMillis: Long,
    val actualMillis: Long,
    val outcome: SessionOutcome,
) {
    fun toLine(): String = "$mode $startMillis $plannedMillis $actualMillis $outcome"

    companion object {
        fun parse(line: String): SessionRecord? {
            val p = line.trim().split(' ')
            if (p.size != 5) return null
            val mode = Mode.entries.firstOrNull { it.name == p[0] && it != Mode.NORMAL } ?: return null
            val outcome = SessionOutcome.entries.firstOrNull { it.name == p[4] } ?: return null
            return SessionRecord(
                mode,
                p[1].toLongOrNull() ?: return null,
                p[2].toLongOrNull() ?: return null,
                p[3].toLongOrNull() ?: return null,
                outcome,
            )
        }
    }
}

/** Where the current session and the unsent outcome queue live; the service backs it with SharedPreferences. */
interface SessionStore {
    fun current(): FocusSession?
    fun setCurrent(session: FocusSession?)
    fun records(): List<SessionRecord>
    fun addRecord(record: SessionRecord)
    fun removeRecords(count: Int)
}

class InMemorySessionStore : SessionStore {
    private var session: FocusSession? = null
    private val log = mutableListOf<SessionRecord>()
    override fun current() = session
    override fun setCurrent(session: FocusSession?) { this.session = session }
    override fun records(): List<SessionRecord> = log.toList()
    override fun addRecord(record: SessionRecord) { log.add(record) }
    override fun removeRecords(count: Int) { repeat(minOf(count, log.size)) { log.removeAt(0) } }
}

/**
 * Focus Session and Beast Mode rules: a session blocks the whole Blocklist with no Passes until its
 * end time. Beast Mode has no early end; only [emergencyExit] leaves it. Plain Kotlin, injected clock.
 */
class FocusSessions(private val clock: Clock, private val store: SessionStore) {
    /** The running session, or null. A session past its end is finalized as COMPLETED here. */
    @Synchronized
    fun active(): FocusSession? {
        val s = store.current() ?: return null
        if (clock.nowMillis() >= s.endMillis) {
            finish(s, SessionOutcome.COMPLETED, s.plannedMillis)
            return null
        }
        return s
    }

    fun mode(): Mode = active()?.mode ?: Mode.NORMAL

    /** Starts FOCUS or BEAST for [minutes]; null if one is already running or the input is invalid. */
    @Synchronized
    fun start(mode: Mode, minutes: Int): FocusSession? {
        if (mode == Mode.NORMAL || minutes <= 0 || active() != null) return null
        val s = FocusSession(mode, clock.nowMillis(), minutes * 60_000L)
        store.setCurrent(s)
        return s
    }

    /** Ends a Focus Session early. False for Beast Mode (no early end) or when nothing is running. */
    @Synchronized
    fun endEarly(): Boolean {
        val s = active() ?: return false
        if (s.mode == Mode.BEAST) return false
        finish(s, SessionOutcome.ENDED_EARLY, elapsed(s))
        return true
    }

    /** The hard exit from Beast Mode (the UI makes the user hold and type first). */
    @Synchronized
    fun emergencyExit(): Boolean {
        val s = active() ?: return false
        if (s.mode != Mode.BEAST) return false
        finish(s, SessionOutcome.EMERGENCY_EXIT, elapsed(s))
        return true
    }

    /** True when the Accessibility Service going off should raise an alert: only during a session. */
    fun shouldAlertServiceDisabled(): Boolean = active() != null

    /** Unsent outcomes, including a session that has just run out. */
    fun records(): List<SessionRecord> { active(); return store.records() }
    fun removeRecords(count: Int) = store.removeRecords(count)

    private fun elapsed(s: FocusSession) = (clock.nowMillis() - s.startMillis).coerceIn(0, s.plannedMillis)

    private fun finish(s: FocusSession, outcome: SessionOutcome, actual: Long) {
        store.setCurrent(null)
        store.addRecord(SessionRecord(s.mode, s.startMillis, s.plannedMillis, actual, outcome))
    }
}

/** The Beast Mode emergency exit: hold for 30 seconds, then type the phrase. */
class EmergencyExitGate(private val clock: Clock) {
    private var downAt: Long? = null
    private var held = false

    fun pressDown() { if (downAt == null) downAt = clock.nowMillis() }

    fun release() {
        refresh()
        downAt = null
    }

    fun holdComplete(): Boolean { refresh(); return held }

    /** 0.0 to 1.0 for the progress bar. */
    fun progress(): Double {
        if (held) return 1.0
        val d = downAt ?: return 0.0
        return ((clock.nowMillis() - d).toDouble() / HOLD_MILLIS).coerceIn(0.0, 1.0)
    }

    fun canExit(typed: String): Boolean = holdComplete() && typed.trim() == PHRASE

    private fun refresh() {
        val d = downAt ?: return
        if (clock.nowMillis() - d >= HOLD_MILLIS) held = true
    }

    companion object {
        const val HOLD_MILLIS = 30_000L
        const val PHRASE = "I choose to quit my focus session"
    }
}

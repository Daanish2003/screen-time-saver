package app.screentimesaver.rules

import kotlin.random.asKotlinRandom

/** How a Focus Session ended. */
enum class SessionOutcome { COMPLETED, ENDED_EARLY, EMERGENCY_EXIT }

/** A running timed session: [mode] is FOCUS or BEAST. */
data class FocusSession(val mode: Mode, val startMillis: Long, val plannedMillis: Long) {
    val endMillis: Long get() = startMillis + plannedMillis

    fun toLine(): String = Wire.session.encode(this)

    companion object {
        fun parse(line: String): FocusSession? = Wire.session.parse(line)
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
    fun toLine(): String = Wire.sessionRecord.encode(this)

    companion object {
        fun parse(line: String): SessionRecord? = Wire.sessionRecord.parse(line)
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

    /** True when blocking going off should raise an alert: only during a session. */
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

/** The Beast Mode emergency exit: hold for 30 seconds, then type the [phrase]; a new gate (each attempt) has a new random phrase. */
class EmergencyExitGate(private val clock: Clock, val phrase: String = ExitPhrase.generate()) {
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

    fun canExit(typed: String): Boolean = holdComplete() && typed.trim() == phrase

    private fun refresh() {
        val d = downAt ?: return
        if (clock.nowMillis() - d >= HOLD_MILLIS) held = true
    }

    companion object {
        const val HOLD_MILLIS = 30_000L
    }
}

/** Random exit phrases, so the words cannot be memorised or pasted from an earlier attempt. */
object ExitPhrase {
    const val WORDS_PER_PHRASE = 5
    private val WORDS = listOf(
        "amber", "anchor", "arrow", "aspen", "badger", "banner", "birch", "breeze", "bridge", "candle",
        "canyon", "cedar", "cinder", "clover", "comet", "copper", "coral", "crane", "dawn", "delta",
        "ember", "falcon", "fern", "flint", "forest", "garnet", "glacier", "harbor", "hazel", "heron",
        "indigo", "island", "jasper", "juniper", "kettle", "lantern", "lichen", "lotus", "maple", "marble",
        "meadow", "mist", "nectar", "oak", "olive", "orchid", "otter", "pebble", "pine", "plume",
        "quartz", "raven", "reef", "river", "saffron", "sage", "sparrow", "summit", "thistle", "tundra",
        "velvet", "willow", "winter", "zephyr",
    )

    /** Unpredictable by default (SecureRandom); tests pass a seeded Random. */
    fun generate(random: kotlin.random.Random = java.security.SecureRandom().asKotlinRandom()): String =
        (1..WORDS_PER_PHRASE).joinToString(" ") { WORDS[random.nextInt(WORDS.size)] }
}

package app.screentimesaver.rules

/** A span of Pause mode; [endMillis] is null while it is still on. */
data class PausePeriod(val startMillis: Long, val endMillis: Long?) {
    fun toLine(): String = "$startMillis ${endMillis ?: ""}".trim()

    companion object {
        fun parse(line: String): PausePeriod? {
            val p = line.trim().split(' ')
            val start = p.getOrNull(0)?.toLongOrNull() ?: return null
            val end = p.getOrNull(1)?.let { it.toLongOrNull() ?: return null }
            return PausePeriod(start, end)
        }
    }
}

/** Where the open Pause (with its optional end time) and the unsent finished periods live. */
interface PauseStore {
    /** The open period and when it lifts itself, if ever. */
    fun current(): Pair<PausePeriod, Long?>?
    fun setCurrent(period: PausePeriod?, untilMillis: Long?)
    fun records(): List<PausePeriod>
    fun addRecord(period: PausePeriod)
    fun removeRecords(count: Int)
}

class InMemoryPauseStore : PauseStore {
    private var cur: Pair<PausePeriod, Long?>? = null
    private val log = mutableListOf<PausePeriod>()
    override fun current() = cur
    override fun setCurrent(period: PausePeriod?, untilMillis: Long?) { cur = period?.let { it to untilMillis } }
    override fun records(): List<PausePeriod> = log.toList()
    override fun addRecord(period: PausePeriod) { log.add(period) }
    override fun removeRecords(count: Int) { repeat(minOf(count, log.size)) { log.removeAt(0) } }
}

/** Pause mode: while on, blocks, Limits, Schedules and Nudges are suspended. Plain Kotlin, injected clock. */
class Pause(private val clock: Clock, private val store: PauseStore) {
    /** The open period, or null. One past its end time is closed (and recorded) here. */
    @Synchronized
    fun current(): PausePeriod? {
        val (period, until) = store.current() ?: return null
        if (until != null && clock.nowMillis() >= until) {
            store.setCurrent(null, null)
            store.addRecord(period.copy(endMillis = until))
            return null
        }
        return period
    }

    fun isPaused(): Boolean = current() != null

    companion object {
        /** Pause is refused during any Focus Session, Beast Mode, or Schedule running as one. */
        fun canStart(sessionMode: Mode, scheduleMode: Mode): Boolean =
            Schedules.stronger(sessionMode, scheduleMode) == Mode.NORMAL
    }

    /** Starts Pause now, lifting itself at [untilMillis] if given; false if already paused. */
    @Synchronized
    fun start(untilMillis: Long? = null): Boolean {
        if (current() != null) return false
        store.setCurrent(PausePeriod(clock.nowMillis(), null), untilMillis)
        return true
    }

    @Synchronized
    fun end(): Boolean {
        val period = current() ?: return false
        store.setCurrent(null, null)
        store.addRecord(period.copy(endMillis = clock.nowMillis()))
        return true
    }

    /** Millis at which the open Pause lifts itself, or null (not paused, or open-ended). */
    fun untilMillis(): Long? { current(); return store.current()?.second }

    /** Unsent finished periods, including one that has just run out. */
    fun records(): List<PausePeriod> { current(); return store.records() }
    fun removeRecords(count: Int) = store.removeRecords(count)
}

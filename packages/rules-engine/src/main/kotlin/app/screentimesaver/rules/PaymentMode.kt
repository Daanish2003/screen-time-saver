package app.screentimesaver.rules

/** Where the open Payment mode window and its unsent finished gaps live. */
interface PaymentStore {
    /** The open window, or null. */
    fun current(): Wire.PaymentState?
    fun setCurrent(state: Wire.PaymentState?)
    fun gaps(): List<Gap>
    fun addGap(gap: Gap)
    fun removeGaps(count: Int)
}

class InMemoryPaymentStore : PaymentStore {
    private var cur: Wire.PaymentState? = null
    private val log = mutableListOf<Gap>()
    override fun current() = cur
    override fun setCurrent(state: Wire.PaymentState?) { cur = state }
    override fun gaps(): List<Gap> = log.toList()
    override fun addGap(gap: Gap) { log.add(gap) }
    override fun removeGaps(count: Int) { repeat(minOf(count, log.size)) { log.removeAt(0) } }
}

/**
 * Payment mode: a one-tap window that suspends all blocking for [DURATION_MILLIS], ends itself, and is
 * recorded as a [Gap] (kind [Gap.PAYMENT]). It does not touch Passes, Pause or Focus Sessions. Plain Kotlin, injected clock.
 */
class PaymentMode(private val clock: Clock, private val store: PaymentStore) {
    /** The open window; one past its end is closed (and recorded) here. */
    @Synchronized
    fun current(): Wire.PaymentState? {
        val state = store.current() ?: return null
        if (clock.nowMillis() >= state.untilMillis) {
            store.setCurrent(null)
            store.addGap(Gap(state.startMillis, state.untilMillis, Gap.PAYMENT))
            return null
        }
        return state
    }

    fun isActive(): Boolean = current() != null

    /** Starts the window now; false if one is already open (it is not extended). */
    @Synchronized
    fun start(): Boolean {
        if (current() != null) return false
        val now = clock.nowMillis()
        store.setCurrent(Wire.PaymentState(now, now + DURATION_MILLIS))
        return true
    }

    /** Millis at which the open window ends, or null when none is open. */
    fun untilMillis(): Long? = current()?.untilMillis

    /** Unsent finished gaps, including one that has just run out. */
    fun gaps(): List<Gap> { current(); return store.gaps() }
    fun removeGaps(count: Int) = store.removeGaps(count)

    companion object {
        const val DURATION_MILLIS = 60_000L
    }
}

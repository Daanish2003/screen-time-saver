package app.screentimesaver.rules

enum class NudgeTrigger { CONTINUOUS, OPENS }

/** How a Nudge ended: Block for 30 min pressed, Dismiss pressed, the owner left the app, or no response in time. */
enum class NudgeOutcome { ACCEPTED, DISMISSED, LEFT, IGNORED }

/** Nudge thresholds and the on/off toggle; the app mirrors them (Settings) and the service reads them. */
data class NudgeSettings(
    val enabled: Boolean = true,
    val continuousMinutes: Int = 10,
    val opensPerHour: Int = 6,
)

/** A Nudge once it has ended. [atMillis] is when it was shown; [bonus] says it earned the small XP bonus. */
data class NudgeRecord(
    val atMillis: Long,
    val pkg: String,
    val trigger: NudgeTrigger,
    val outcome: NudgeOutcome,
    val bonus: Boolean,
) {
    fun toLine(): String = "$atMillis $pkg $trigger $outcome ${if (bonus) 1 else 0}"

    companion object {
        fun parse(line: String): NudgeRecord? {
            val p = line.trim().split(' ')
            if (p.size != 5) return null
            return NudgeRecord(
                p[0].toLongOrNull() ?: return null,
                p[1],
                NudgeTrigger.entries.firstOrNull { it.name == p[2] } ?: return null,
                NudgeOutcome.entries.firstOrNull { it.name == p[3] } ?: return null,
                when (p[4]) { "1" -> true; "0" -> false; else -> return null },
            )
        }
    }
}

/** A Nudge that was shown and has not ended yet. */
data class PendingNudge(val pkg: String, val atMillis: Long, val trigger: NudgeTrigger)

/** Where Nudge state lives; the service backs it with SharedPreferences. */
interface NudgeStore {
    fun opens(pkg: String): List<Long>
    fun addOpen(pkg: String, atMillis: Long)

    /** Every Nudge shown recently (package, time), for the cooldown and the daily cap. */
    fun shown(): List<Pair<String, Long>>
    fun addShown(pkg: String, atMillis: Long)

    /** Times bonuses were granted, for the daily bonus cap. */
    fun bonuses(): List<Long>
    fun addBonus(atMillis: Long)

    fun pending(): PendingNudge?
    fun setPending(p: PendingNudge?)

    /** When the 30-minute block created by accepting a Nudge on [pkg] ends. */
    fun blockedUntil(pkg: String): Long?
    fun setBlockedUntil(pkg: String, untilMillis: Long)

    /** Ended Nudges not yet stored by the app, oldest first. */
    fun records(): List<NudgeRecord>
    fun addRecord(record: NudgeRecord)
    fun removeRecords(count: Int)
}

class InMemoryNudgeStore : NudgeStore {
    private val opens = mutableMapOf<String, MutableList<Long>>()
    private val shown = mutableListOf<Pair<String, Long>>()
    private val bonuses = mutableListOf<Long>()
    private var pending: PendingNudge? = null
    private val blocks = mutableMapOf<String, Long>()
    private val log = mutableListOf<NudgeRecord>()

    override fun opens(pkg: String): List<Long> = opens[pkg].orEmpty().toList()
    override fun addOpen(pkg: String, atMillis: Long) { opens.getOrPut(pkg) { mutableListOf() }.add(atMillis) }
    override fun shown() = shown.toList()
    override fun addShown(pkg: String, atMillis: Long) { shown.add(pkg to atMillis) }
    override fun bonuses() = bonuses.toList()
    override fun addBonus(atMillis: Long) { bonuses.add(atMillis) }
    override fun pending() = pending
    override fun setPending(p: PendingNudge?) { pending = p }
    override fun blockedUntil(pkg: String) = blocks[pkg]
    override fun setBlockedUntil(pkg: String, untilMillis: Long) { blocks[pkg] = untilMillis }
    override fun records() = log.toList()
    override fun addRecord(record: NudgeRecord) { log.add(record) }
    override fun removeRecords(count: Int) { repeat(minOf(count, log.size)) { log.removeAt(0) } }
}

/**
 * Nudges: a gentle notification when habitual use of a Blocklist app is detected. Plain Kotlin,
 * injected clock. The caller says whether Nudges are silenced (Schedules, Focus, Beast Mode, Pause).
 */
class Nudges(
    private val clock: Clock,
    private val store: NudgeStore = InMemoryNudgeStore(),
    private val settings: NudgeSettings = NudgeSettings(),
) {
    /** Counts a fresh open of [pkg], for the opens-in-an-hour trigger. */
    @Synchronized
    fun recordOpen(pkg: String) {
        store.addOpen(pkg, clock.nowMillis())
    }

    /** Millis until the app in front since [stayStartMillis] has been used continuously long enough; null if already past or off. */
    fun msUntilContinuous(stayStartMillis: Long): Long? {
        if (!settings.enabled) return null
        val left = stayStartMillis + settings.continuousMinutes * MIN - clock.nowMillis()
        return left.takeIf { it > 0 }
    }

    /**
     * Decides whether to Nudge now about [pkg], in front since [stayStartMillis] (null if not known).
     * Returns the trigger when a Nudge should be shown; it is then recorded as shown and pending.
     */
    @Synchronized
    fun maybeNudge(pkg: String, stayStartMillis: Long?, silenced: Boolean): NudgeTrigger? {
        if (!settings.enabled || silenced) return null
        val now = clock.nowMillis()
        val trigger = when {
            stayStartMillis != null && now - stayStartMillis >= settings.continuousMinutes * MIN -> NudgeTrigger.CONTINUOUS
            store.opens(pkg).count { it > now - HOUR && it <= now } >= settings.opensPerHour -> NudgeTrigger.OPENS
            else -> return null
        }
        val shown = store.shown()
        if (shown.any { it.first == pkg && now - it.second < COOLDOWN_MILLIS }) return null
        val today = clock.dayOf(now)
        if (shown.count { clock.dayOf(it.second) == today } >= MAX_PER_DAY) return null
        closeStalePending()
        store.addShown(pkg, now)
        store.setPending(PendingNudge(pkg, now, trigger))
        return trigger
    }

    /** Block for 30 min was pressed: creates the block and ends the Nudge. Null if [pkg] has no pending Nudge. */
    @Synchronized
    fun accept(pkg: String): Long? {
        val p = store.pending()?.takeIf { it.pkg == pkg } ?: return null
        val until = clock.nowMillis() + BLOCK_MILLIS
        store.setBlockedUntil(pkg, until)
        finish(p, NudgeOutcome.ACCEPTED, respondedInTime = true)
        return until
    }

    /** Dismiss was pressed: ends the Nudge with no bonus. */
    @Synchronized
    fun dismiss(pkg: String) {
        val p = store.pending()?.takeIf { it.pkg == pkg } ?: return
        finish(p, NudgeOutcome.DISMISSED, respondedInTime = false)
    }

    /** The owner left [pkg]: within the response window that counts as heeding the Nudge. */
    @Synchronized
    fun onLeft(pkg: String) {
        val p = store.pending()?.takeIf { it.pkg == pkg } ?: return
        finish(p, if (inWindow(p)) NudgeOutcome.LEFT else NudgeOutcome.IGNORED, respondedInTime = true)
    }

    /** When the 30-minute block on [pkg] ends, or null if none is running. */
    fun blockedUntil(pkg: String): Long? = store.blockedUntil(pkg)?.takeIf { it > clock.nowMillis() }

    /** Ends a pending Nudge that is past its window with no response (also run before a new Nudge). */
    @Synchronized
    fun closeStalePending() {
        val p = store.pending() ?: return
        if (!inWindow(p)) finish(p, NudgeOutcome.IGNORED, respondedInTime = false)
    }

    fun records(): List<NudgeRecord> = store.records()
    fun removeRecords(count: Int) = store.removeRecords(count)

    private fun inWindow(p: PendingNudge) = clock.nowMillis() - p.atMillis <= RESPONSE_WINDOW_MILLIS

    private fun finish(p: PendingNudge, outcome: NudgeOutcome, respondedInTime: Boolean) {
        val now = clock.nowMillis()
        val wanted = respondedInTime && outcome != NudgeOutcome.IGNORED && inWindow(p)
        val today = clock.dayOf(now)
        val bonus = wanted && store.bonuses().count { clock.dayOf(it) == today } < MAX_BONUSES_PER_DAY
        if (bonus) store.addBonus(now)
        store.setPending(null)
        store.addRecord(NudgeRecord(p.atMillis, p.pkg, p.trigger, outcome, bonus))
    }

    companion object {
        private const val MIN = 60_000L
        private const val HOUR = 60 * MIN
        const val COOLDOWN_MILLIS = 30 * MIN
        const val BLOCK_MILLIS = 30 * MIN
        const val RESPONSE_WINDOW_MILLIS = 2 * MIN
        const val MAX_PER_DAY = 5
        const val MAX_BONUSES_PER_DAY = 3
        /** XP granted per bonus-earning Nudge response. */
        const val BONUS_XP = 2
    }
}

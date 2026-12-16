package app.screentimesaver.rules

/** Source of "now", injected so the engine is deterministic under test. */
interface Clock {
    fun nowMillis(): Long

    /** Offset of local time from UTC at [millis]; tests override it to stay timezone-independent. */
    fun offsetMillis(millis: Long): Long = java.util.TimeZone.getDefault().getOffset(millis).toLong()

    /** Local-calendar day number of [millis]; Passes are capped per day. */
    fun dayOf(millis: Long): Long = Math.floorDiv(millis + offsetMillis(millis), 86_400_000L)

    /** Millis at which local-calendar [day] begins (counters reset there). */
    fun dayStart(day: Long): Long {
        val guess = day * 86_400_000L
        return guess - offsetMillis(guess)
    }

    /** The next local midnight strictly after [millis]: when per-day counters reset. */
    fun nextMidnight(millis: Long): Long = dayStart(dayOf(millis) + 1)

    /** Local minutes since midnight at [millis], 0..1439. */
    fun minuteOfDay(millis: Long): Int =
        (Math.floorMod(millis + offsetMillis(millis), 86_400_000L) / 60_000L).toInt()

    /** ISO weekday of a local day number from [dayOf]: 1 = Monday .. 7 = Sunday. */
    fun weekdayOfDay(day: Long): Int = Math.floorMod(day + 3, 7L).toInt() + 1
}

/** The set of all Blocks, by Android package name. */
class Blocklist private constructor(val packages: Set<String>) {
    operator fun contains(pkg: String): Boolean = pkg in packages

    companion object {
        fun of(packages: Collection<String>): Blocklist =
            Blocklist(packages.map { it.trim() }.filter { it.isNotEmpty() }.toSet())
    }
}

/** What is running: normal blocking, a Focus Session, or Beast Mode. */
enum class Mode { NORMAL, FOCUS, BEAST }

sealed interface Decision {
    data object Allow : Decision

    /** [canContinue] is false in Focus Sessions, Beast Mode and once the daily Pass cap is used. */
    data class Block(
        val pkg: String,
        val canContinue: Boolean,
        /** The Limit that was reached, or null for a plain Blocklist block. */
        val over: LimitOver? = null,
        val streak: Int = 0,
        /** The mode that applied: a Focus Session, Beast Mode, or a Schedule running as one. */
        val mode: Mode = Mode.NORMAL,
        /** True when a Schedule is part of why this was blocked. */
        val scheduled: Boolean = false,
        val passesToday: Int = 0,
        val opensThisWeek: Int = 0,
        /** True for the 30-minute block created by accepting a Nudge. */
        val timed: Boolean = false,
        /** True when a Habit gate is locking this app until its Habit is done today. */
        val gated: Boolean = false,
    ) : Decision
}

/** What to do with a network request for a host (see [RulesEngine.onSiteRequest]). */
sealed interface SiteDecision {
    /** Not blocked, or under a Pass: let it through. */
    data object Allow : SiteDecision

    /** Blocked and not requested by the app in front: fail the connection, no screen, no event. */
    data object Drop : SiteDecision

    /** Blocked and requested by the app in front: fail the connection and raise the block screen. */
    data class Show(val block: Decision.Block) : SiteDecision
}

enum class Outcome { WENT_BACK, CONTINUED }

/** The reason chips offered on the block screen (no typing). */
val REASON_CHIPS = listOf("Bored", "Message someone", "Look something up", "Habit", "Work", "Other")

/** A 5-minute Pass for [pkg], ending at [expiresAtMillis]. */
data class Pass(val pkg: String, val expiresAtMillis: Long)

/** Where granted Passes (grant times per app) are kept; the service backs it with SharedPreferences. */
interface PassStore {
    fun grants(pkg: String): List<Long>
    fun add(pkg: String, atMillis: Long)
}

class InMemoryPassStore : PassStore {
    private val map = mutableMapOf<String, MutableList<Long>>()
    override fun grants(pkg: String): List<Long> = map[pkg].orEmpty()
    override fun add(pkg: String, atMillis: Long) { map.getOrPut(pkg) { mutableListOf() }.add(atMillis) }
}

/** A record that a Block was triggered (app, time, outcome, and the reason chip when continuing). */
data class BlockEvent(val pkg: String, val atMillis: Long, val outcome: Outcome, val reason: String? = null, val note: String? = null) {
    fun toLine(): String = Wire.event.encode(this)

    companion object {
        fun parse(line: String): BlockEvent? = Wire.event.parse(line)
    }
}

/** Pure-Kotlin rules engine. No Android imports: it must run on the plain JVM. */
class RulesEngine(
    private val clock: Clock,
    private val passes: PassStore = InMemoryPassStore(),
    private val counters: CounterStore = InMemoryCounterStore(),
    private val streak: StreakSource = StreakSource { 0 },
    /** Read on every call so Settings changes apply to the next Block; always clamped. */
    private val settings: () -> PassSettings = { PassSettings() },
) {
    /** The Pass length, daily cap and countdown currently in force. */
    fun currentSettings(): PassSettings = settings().sanitized()

    private fun passMillis(): Long = currentSettings().passMinutes * MIN

    /**
     * [openStartMillis] is when the current open of [pkg] began (for minutes-per-open and the
     * live part of today's minutes); null when [pkg] is not in front right now.
     */
    fun onForegroundApp(
        pkg: String,
        blocklist: Blocklist,
        mode: Mode = Mode.NORMAL,
        limits: List<Limit> = emptyList(),
        openStartMillis: Long? = null,
        schedules: List<Schedule> = emptyList(),
        paused: Boolean = false,
        blockedUntilMillis: Long? = null,
        /** Exempt apps (see [ExemptApps]): never blocked, and their time never counts toward a Limit. */
        exempt: Set<String> = emptySet(),
        /** True while Payment mode is on: all blocking is suspended, like Pause but self-ending. */
        paymentMode: Boolean = false,
        /** Habit gates (see [HabitGate]): a locked one blocks like an open Schedule; Payment mode and exempt apps still win. */
        gates: List<HabitGate> = emptyList(),
    ): Decision {
        if (pkg in exempt) return Decision.Allow
        // Pause suspends everything: blocks, Limits and Schedules.
        if (paused || paymentMode) return Decision.Allow
        // A 30-minute block from an accepted Nudge: no Continue, whatever else applies.
        if (blockedUntilMillis != null && clock.nowMillis() < blockedUntilMillis) {
            return Decision.Block(
                pkg,
                canContinue = false,
                streak = streak.current(),
                passesToday = passesToday(pkg),
                opensThisWeek = opensThisWeek(pkg),
                timed = true,
            )
        }
        val scheduleMode = Schedules.modeFor(clock, schedules, pkg)
        val gated = HabitGates.locked(clock, gates, pkg)
        val effective = Schedules.stronger(mode, scheduleMode, if (gated) Mode.FOCUS else null)
        val over = limitReached(pkg, withoutExempt(limits, exempt), openStartMillis)
        if (pkg !in blocklist && over == null && scheduleMode == null && !gated) return Decision.Allow
        if (effective == Mode.NORMAL && passExpiresAt(pkg) != null) return Decision.Allow
        return Decision.Block(
            pkg,
            canContinue = canContinue(pkg, effective),
            over = over,
            streak = streak.current(),
            mode = effective,
            scheduled = scheduleMode != null,
            gated = gated,
            passesToday = passesToday(pkg),
            opensThisWeek = opensThisWeek(pkg),
        )
    }

    /**
     * A request for [host] was seen. Sites are keyed by their domain wherever apps are keyed by package
     * (Passes, Block events, Schedule and Habit gate targets). Always-block [sites], Schedules and Habit
     * gates apply, like an app; Limits and Stays do not. A Schedule or locked gate runs the Site as a
     * Focus Session or Beast Mode: no Pass, and an earlier Pass does not let it through. [inFront] is
     * true when the app in front is the one that asked; [fromExempt] when the asker is an Exempt app,
     * whose traffic is never filtered.
     */
    fun onSiteRequest(
        host: String,
        sites: Set<String>,
        inFront: Boolean,
        mode: Mode = Mode.NORMAL,
        paused: Boolean = false,
        paymentMode: Boolean = false,
        schedules: List<Schedule> = emptyList(),
        gates: List<HabitGate> = emptyList(),
        fromExempt: Boolean = false,
    ): SiteDecision {
        if (fromExempt || paused || paymentMode) return SiteDecision.Allow
        val known = sites + schedules.flatMap { it.packages } + gates.flatMap { it.packages }
        val site = Sites.siteOf(known, host) ?: return SiteDecision.Allow
        val scheduleMode = Schedules.modeFor(clock, schedules, site)
        val gated = HabitGates.locked(clock, gates, site)
        if (Sites.siteOf(sites, host) == null && scheduleMode == null && !gated) return SiteDecision.Allow
        val effective = Schedules.stronger(mode, scheduleMode, if (gated) Mode.FOCUS else null)
        if (effective == Mode.NORMAL && passExpiresAt(site) != null) return SiteDecision.Allow
        if (!inFront) return SiteDecision.Drop
        return SiteDecision.Show(
            Decision.Block(
                site,
                canContinue = canContinue(site, effective),
                streak = streak.current(),
                mode = effective,
                scheduled = scheduleMode != null,
                gated = gated,
                passesToday = passesToday(site),
            ),
        )
    }

    /** Adds a finished Stay to today's (and, across midnight, earlier days') minutes. */
    fun recordStay(pkg: String, startMillis: Long, endMillis: Long) {
        var from = startMillis
        while (from < endMillis) {
            val day = clock.dayOf(from)
            val to = minOf(endMillis, clock.dayStart(day + 1))
            if (to <= from) { counters.add(day, pkg, endMillis - from, 0); return }
            counters.add(day, pkg, to - from, 0)
            from = to
        }
    }

    /** Counts a fresh open of [pkg] today. */
    fun recordOpen(pkg: String) {
        counters.add(clock.dayOf(clock.nowMillis()), pkg, 0, 1)
    }

    /** Millis until the soonest minutes Limit on [pkg] is reached while it stays in front; null if none can be. */
    fun msUntilLimit(pkg: String, limits: List<Limit>, openStartMillis: Long, exempt: Set<String> = emptySet()): Long? {
        val now = clock.nowMillis()
        return withoutExempt(limits, exempt).filter { pkg in it.packages }.flatMap { l ->
            when (l.kind) {
                LimitKind.MINUTES -> listOf(l.value * MIN - usedMs(l, openStartMillis))
                LimitKind.OPENS -> l.minutesPerOpen?.let { listOf(it * MIN - (now - openStartMillis)) }.orEmpty()
            }
        }.filter { it > 0 }.minOrNull()
    }

    private fun withoutExempt(limits: List<Limit>, exempt: Set<String>): List<Limit> =
        if (exempt.isEmpty()) limits else limits.map { it.copy(packages = it.packages - exempt) }

    private fun usedMs(limit: Limit, openStartMillis: Long?): Long {
        val now = clock.nowMillis()
        val today = clock.dayOf(now)
        val stored = limit.packages.sumOf { counters.get(today, it).ms }
        val live = openStartMillis?.let { now - maxOf(it, clock.dayStart(today)) } ?: 0L
        return stored + maxOf(0L, live)
    }

    private fun limitReached(pkg: String, limits: List<Limit>, openStartMillis: Long?): LimitOver? {
        val now = clock.nowMillis()
        val today = clock.dayOf(now)
        for (l in limits) {
            if (pkg !in l.packages) continue
            when (l.kind) {
                LimitKind.MINUTES -> {
                    val used = usedMs(l, openStartMillis)
                    if (used >= l.value * MIN) {
                        return LimitOver(OverKind.MINUTES, ((used - l.value * MIN) / MIN).toInt(), l.value)
                    }
                }
                LimitKind.OPENS -> {
                    val opens = l.packages.sumOf { counters.get(today, it).opens }
                    if (opens > l.value) return LimitOver(OverKind.OPENS, opens - l.value, l.value)
                    val perOpen = l.minutesPerOpen
                    if (perOpen != null && openStartMillis != null && now - openStartMillis >= perOpen * MIN) {
                        return LimitOver(OverKind.PER_OPEN, ((now - openStartMillis - perOpen * MIN) / MIN).toInt(), perOpen)
                    }
                }
            }
        }
        return null
    }

    private fun opensThisWeek(pkg: String): Int {
        val today = clock.dayOf(clock.nowMillis())
        return (today - 6..today).sumOf { counters.get(it, pkg).opens }
    }

    fun canContinue(pkg: String, mode: Mode): Boolean =
        mode == Mode.NORMAL && passesToday(pkg) < currentSettings().dailyCap

    /** Grants a Pass, or null when Continue is not allowed (Focus/Beast, cap reached, unknown reason chip). */
    fun grantPass(pkg: String, mode: Mode, reason: String): Pass? {
        if (reason !in REASON_CHIPS || !canContinue(pkg, mode)) return null
        val now = clock.nowMillis()
        passes.add(pkg, now)
        return Pass(pkg, now + passMillis())
    }

    /** When the active Pass for [pkg] ends, or null if none is active. */
    fun passExpiresAt(pkg: String): Long? {
        val now = clock.nowMillis()
        return passes.grants(pkg).map { it + passMillis() }.filter { it > now }.maxOrNull()
    }

    fun recordOutcome(pkg: String, outcome: Outcome, reason: String? = null, note: String? = null): BlockEvent =
        BlockEvent(pkg, clock.nowMillis(), outcome, reason, IntentNote.sanitize(note))

    fun passesToday(pkg: String): Int {
        val today = clock.dayOf(clock.nowMillis())
        return passes.grants(pkg).count { clock.dayOf(it) == today }
    }

    companion object {
        private const val MIN = 60_000L
    }
}

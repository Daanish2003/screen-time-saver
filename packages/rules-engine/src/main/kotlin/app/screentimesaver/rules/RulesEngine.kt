package app.screentimesaver.rules

/** Source of "now", injected so the engine is deterministic under test. */
interface Clock {
    fun nowMillis(): Long

    /** Local-calendar day number of [millis]; Passes are capped per day. */
    fun dayOf(millis: Long): Long {
        val offset = java.util.TimeZone.getDefault().getOffset(millis)
        return Math.floorDiv(millis + offset, 86_400_000L)
    }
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
    data class Block(val pkg: String, val canContinue: Boolean) : Decision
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
data class BlockEvent(val pkg: String, val atMillis: Long, val outcome: Outcome, val reason: String? = null) {
    fun toLine(): String = listOfNotNull("$atMillis $pkg $outcome", reason).joinToString(" ")

    companion object {
        fun parse(line: String): BlockEvent? {
            val parts = line.trim().split(' ', limit = 4)
            if (parts.size < 3) return null
            val at = parts[0].toLongOrNull() ?: return null
            val outcome = Outcome.entries.firstOrNull { it.name == parts[2] } ?: return null
            return BlockEvent(parts[1], at, outcome, parts.getOrNull(3))
        }
    }
}

/** Pure-Kotlin rules engine. No Android imports: it must run on the plain JVM. */
class RulesEngine(private val clock: Clock, private val passes: PassStore = InMemoryPassStore()) {
    fun onForegroundApp(pkg: String, blocklist: Blocklist, mode: Mode = Mode.NORMAL): Decision {
        if (pkg !in blocklist) return Decision.Allow
        if (mode == Mode.NORMAL && passExpiresAt(pkg) != null) return Decision.Allow
        return Decision.Block(pkg, canContinue = canContinue(pkg, mode))
    }

    fun canContinue(pkg: String, mode: Mode): Boolean =
        mode == Mode.NORMAL && passesToday(pkg) < MAX_PASSES_PER_DAY

    /** Grants a Pass, or null when Continue is not allowed (Focus/Beast, cap reached, unknown reason chip). */
    fun grantPass(pkg: String, mode: Mode, reason: String): Pass? {
        if (reason !in REASON_CHIPS || !canContinue(pkg, mode)) return null
        val now = clock.nowMillis()
        passes.add(pkg, now)
        return Pass(pkg, now + PASS_MILLIS)
    }

    /** When the active Pass for [pkg] ends, or null if none is active. */
    fun passExpiresAt(pkg: String): Long? {
        val now = clock.nowMillis()
        return passes.grants(pkg).map { it + PASS_MILLIS }.filter { it > now }.maxOrNull()
    }

    fun recordOutcome(pkg: String, outcome: Outcome, reason: String? = null): BlockEvent =
        BlockEvent(pkg, clock.nowMillis(), outcome, reason)

    private fun passesToday(pkg: String): Int {
        val today = clock.dayOf(clock.nowMillis())
        return passes.grants(pkg).count { clock.dayOf(it) == today }
    }

    companion object {
        const val PASS_MILLIS = 5 * 60_000L
        const val MAX_PASSES_PER_DAY = 3
    }
}

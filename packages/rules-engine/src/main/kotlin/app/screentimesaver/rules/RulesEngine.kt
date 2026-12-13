package app.screentimesaver.rules

/** Source of "now", injected so the engine is deterministic under test. */
interface Clock {
    fun nowMillis(): Long
}

/** The set of all Blocks, by Android package name. */
class Blocklist private constructor(val packages: Set<String>) {
    operator fun contains(pkg: String): Boolean = pkg in packages

    companion object {
        fun of(packages: Collection<String>): Blocklist =
            Blocklist(packages.map { it.trim() }.filter { it.isNotEmpty() }.toSet())
    }
}

sealed interface Decision {
    data object Allow : Decision
    data class Block(val pkg: String) : Decision
}

enum class Outcome { WENT_BACK }

/** A record that a Block was triggered (app, time, outcome). */
data class BlockEvent(val pkg: String, val atMillis: Long, val outcome: Outcome) {
    fun toLine(): String = "$atMillis $pkg $outcome"

    companion object {
        fun parse(line: String): BlockEvent? {
            val parts = line.trim().split(' ')
            if (parts.size != 3) return null
            val at = parts[0].toLongOrNull() ?: return null
            val outcome = Outcome.entries.firstOrNull { it.name == parts[2] } ?: return null
            return BlockEvent(parts[1], at, outcome)
        }
    }
}

/** Pure-Kotlin rules engine. No Android imports: it must run on the plain JVM. */
class RulesEngine(private val clock: Clock) {
    fun onForegroundApp(pkg: String, blocklist: Blocklist): Decision =
        if (pkg in blocklist) Decision.Block(pkg) else Decision.Allow

    fun recordOutcome(pkg: String, outcome: Outcome): BlockEvent =
        BlockEvent(pkg, clock.nowMillis(), outcome)
}

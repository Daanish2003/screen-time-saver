package app.screentimesaver.rules

enum class LimitKind { MINUTES, OPENS }

/**
 * A Daily Limit (MINUTES: [value] minutes per day) or Open Limit (OPENS: [value] opens per day,
 * optionally [minutesPerOpen] minutes each) over [packages]: one app, or every member of a Group.
 */
data class Limit(val kind: LimitKind, val value: Int, val minutesPerOpen: Int?, val packages: Set<String>) {
    /** Mirror line: "KIND value perOpenOr0 pkg,pkg". */
    fun toLine(): String = "$kind $value ${minutesPerOpen ?: 0} ${packages.sorted().joinToString(",")}"

    companion object {
        fun parse(line: String): Limit? {
            val p = line.trim().split(' ')
            if (p.size != 4) return null
            val kind = LimitKind.entries.firstOrNull { it.name == p[0] } ?: return null
            val value = p[1].toIntOrNull()?.takeIf { it > 0 } ?: return null
            val perOpen = p[2].toIntOrNull()?.takeIf { it > 0 }
            val pkgs = p[3].split(',').filter { it.isNotBlank() }.toSet()
            if (pkgs.isEmpty()) return null
            return Limit(kind, value, if (kind == LimitKind.OPENS) perOpen else null, pkgs)
        }
    }
}

enum class OverKind { MINUTES, OPENS, PER_OPEN }

/** Which Limit was reached and by how much: minutes over, opens over, or minutes over in this open. */
data class LimitOver(val kind: OverKind, val amount: Int, val limit: Int)

/** Streak for the block screen. Ticket #27 supplies the real value; until then it is 0. */
fun interface StreakSource {
    fun current(): Int
}

data class Counts(val ms: Long, val opens: Int)

/** Per-day, per-app usage counters kept by the service itself (the app need not be running). */
interface CounterStore {
    fun get(day: Long, pkg: String): Counts
    fun add(day: Long, pkg: String, ms: Long, opens: Int)
}

class InMemoryCounterStore : CounterStore {
    private val map = mutableMapOf<Pair<Long, String>, Counts>()
    override fun get(day: Long, pkg: String): Counts = map[day to pkg] ?: Counts(0, 0)
    override fun add(day: Long, pkg: String, ms: Long, opens: Int) {
        val c = get(day, pkg)
        map[day to pkg] = Counts(c.ms + ms, c.opens + opens)
    }
}

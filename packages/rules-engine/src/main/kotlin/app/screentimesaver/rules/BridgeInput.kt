package app.screentimesaver.rules

/**
 * Checks for values that arrive from JS over the Kotlin bridge. Each returns the clean value, or null
 * when it is malformed; callers then ignore the whole call so a stored list is never half-written or
 * split by a stray delimiter (newline, comma, space). Plain Kotlin so the JVM tests cover it.
 */
object BridgeInput {
    const val MAX_LINE_CHARS = 4096
    const val MAX_LINES = 2000
    const val MAX_VALUE_CHARS = 200_000
    private const val MAX_KEY_CHARS = 64
    private const val MAX_MINUTES = 24 * 60

    private val PACKAGE = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")
    private val KEY = Regex("^[A-Za-z0-9_.-]+$")

    fun packageName(s: String): String? = s.takeIf { it.length <= 255 && PACKAGE.matches(it) }

    /** Every entry must be a valid package name, or the whole list is rejected. */
    fun packages(list: List<String>): List<String>? {
        if (list.size > MAX_LINES) return null
        return list.map { packageName(it) ?: return null }
    }

    /** Every entry must already be a clean Site domain ([Sites.normalize] leaves it unchanged), or the whole list is rejected. */
    fun sites(list: List<String>): List<String>? {
        if (list.size > MAX_LINES) return null
        return list.map { s -> s.takeIf { Sites.normalize(it) == it } ?: return null }
    }

    /** Mirror lines (one JSON message each): no line breaks inside a line, and each must parse with [parse]. */
    fun lines(list: List<String>, parse: (String) -> Any?): List<String>? {
        if (list.size > MAX_LINES) return null
        for (l in list) {
            if (l.isEmpty() || l.length > MAX_LINE_CHARS || l.any { it == '\n' || it == '\r' }) return null
            if (parse(l) == null) return null
        }
        return list
    }

    fun mode(name: String): Mode? = Mode.entries.firstOrNull { it.name == name }

    /** FOCUS or BEAST only. */
    fun sessionMode(name: String): Mode? = mode(name)?.takeIf { it != Mode.NORMAL }

    fun sessionMinutes(minutes: Int): Int? = minutes.takeIf { it in 1..MAX_MINUTES }

    fun key(k: String): String? = k.takeIf { it.length in 1..MAX_KEY_CHARS && KEY.matches(it) }

    fun value(v: String): String? = v.takeIf { it.length <= MAX_VALUE_CHARS }
}

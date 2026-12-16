package app.screentimesaver.rules

/**
 * Deep links the block screen's secondary actions open in the app (Expo Router routes under the
 * `stillquest` scheme). Opening them needs no permission beyond the overlay the block screen already has.
 */
object BlockLinks {
    const val SCHEME = "stillquest"
    const val LOG_URGE_LABEL = "Log this urge"
    const val STARTER_LABEL = "Do my Starter version"

    /** The route `/habit/next` resolves the next due Habit, or Today when none is due. */
    const val STARTER = "$SCHEME://habit/next"

    /** The Urge log, pre-filled with the blocked app. */
    fun urge(pkg: String): String = "$SCHEME://urge?pkg=${encode(pkg)}"

    /** The Urge log, pre-filled with the blocked Site (`?site=`; the app side lands with the Urge ticket). */
    fun urgeSite(site: String): String = "$SCHEME://urge?site=${encode(site)}"

    private const val HEX = "0123456789ABCDEF"

    private fun encode(s: String): String = buildString {
        for (b in s.toByteArray(Charsets.UTF_8)) {
            val c = b.toInt() and 0xFF
            val ch = c.toChar()
            if (ch in 'A'..'Z' || ch in 'a'..'z' || ch in '0'..'9' || ch in "-._~") {
                append(ch)
            } else {
                append('%').append(HEX[c shr 4]).append(HEX[c and 15])
            }
        }
    }
}

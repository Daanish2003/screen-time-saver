package app.screentimesaver.rules

/** What the service should do about one window-state change. */
sealed interface ForegroundChange {
    /** Nothing: same app again, system UI, keyboard, or our own overlay. */
    data object Ignore : ForegroundChange

    /** Our own app came forward: close the open Stay and forget the previous app. */
    data object OwnApp : ForegroundChange

    /** Another app came forward: close the old Stay, then begin a new one for [pkg] and evaluate it. */
    data class Switch(val pkg: String) : ForegroundChange
}

/**
 * Which app is in front, and since when. The decision half of the service's window-state handling,
 * kept free of Android so it can be tested: the service feeds it events and acts on the answers.
 */
class ForegroundTracker(private val ownPackage: String) {
    var current: String? = null
        private set
    var stayStart: Long = 0
        private set

    /** [isKeyboard] is asked lazily, only for a package that would otherwise be a real app switch. */
    fun onWindowChange(pkg: String, overlayUp: Boolean, isKeyboard: (String) -> Boolean): ForegroundChange {
        if (pkg == ownPackage) {
            // Our own overlay also reports as this package, so ignore events while it is up.
            return if (!overlayUp && current != null) ForegroundChange.OwnApp else ForegroundChange.Ignore
        }
        if (pkg == current || pkg == SYSTEM_UI || isKeyboard(pkg)) return ForegroundChange.Ignore
        return ForegroundChange.Switch(pkg)
    }

    fun begin(pkg: String, nowMillis: Long) {
        current = pkg
        stayStart = nowMillis
    }

    /** Forgets the app in front (after its Stay was closed). */
    fun clear() {
        current = null
        stayStart = 0
    }

    /**
     * The Blocklist, a Limit or a Schedule changed. The app in front, if any, must be evaluated again
     * even though no window event will come for it (it is already in front).
     */
    fun onRulesChanged(): String? = current

    companion object {
        const val SYSTEM_UI = "com.android.systemui"
    }
}

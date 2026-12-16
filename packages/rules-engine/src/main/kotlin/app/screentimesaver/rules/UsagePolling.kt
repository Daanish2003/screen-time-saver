package app.screentimesaver.rules

/** One UsageStats event reduced to what foreground detection needs (times in epoch millis). */
data class UsageEvent(val timeMillis: Long, val pkg: String, val kind: Kind) {
    enum class Kind { FOREGROUND, BACKGROUND, OTHER }
}

/**
 * Which app is in front, derived from UsageStats events. Android-free so it can be tested: the poller
 * feeds it events and acts on [current]. A change of [current] feeds [ForegroundTracker.onWindowChange].
 */
class ForegroundResolver {
    var current: String? = null
        private set
    private var lastEventTime = 0L

    fun feed(events: List<UsageEvent>) {
        for (e in events.sortedBy { it.timeMillis }) {
            lastEventTime = maxOf(lastEventTime, e.timeMillis)
            when (e.kind) {
                UsageEvent.Kind.FOREGROUND -> current = e.pkg
                // Only the app in front can leave the front; a late event of an older app is stale.
                UsageEvent.Kind.BACKGROUND -> if (current == e.pkg) current = null
                UsageEvent.Kind.OTHER -> {}
            }
        }
    }

    /** Where the next UsageStats query starts: the first one looks back, later ones re-read the last event. */
    fun queryFrom(nowMillis: Long): Long =
        if (lastEventTime == 0L) nowMillis - INITIAL_LOOKBACK_MS else lastEventTime

    companion object {
        const val INITIAL_LOOKBACK_MS = 60 * 60 * 1000L
    }
}

/** Whether blocking works right now, and if not, the one tap that fixes it. */
sealed interface BlockingStatus {
    data object On : BlockingStatus

    data class Off(val fix: Fix) : BlockingStatus

    /** What turns blocking back on; [needsPermission] fixes open a settings screen, RESTART restarts the service. */
    enum class Fix(val needsPermission: Boolean) {
        USAGE_ACCESS(true),
        OVERLAY(true),
        RESTART(false),

        /** Site blocking was turned on but the local VPN is off (revoked, another VPN took over, killed). */
        SITE_VPN(true),
    }

    companion object {
        /** [siteVpnOk] is false only when the owner turned Site blocking on and the VPN is not running. */
        fun of(usageAccess: Boolean, overlay: Boolean, running: Boolean, siteVpnOk: Boolean = true): BlockingStatus = when {
            !usageAccess -> Off(Fix.USAGE_ACCESS)
            !overlay -> Off(Fix.OVERLAY)
            !running -> Off(Fix.RESTART)
            !siteVpnOk -> Off(Fix.SITE_VPN)
            else -> On
        }
    }
}

package expo.modules.blocker

import android.content.Context
import app.screentimesaver.rules.Mode
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Blocklist, Limits, Streak and the Focus mode flag: what the service enforces. Lines are [app.screentimesaver.rules.Wire] JSON. */
internal fun ModuleDefinitionBuilder.rulesApi(context: () -> Context) {
  // Replaces the Blocklist; mirrored to SharedPreferences where the service reads it.
  Function("setBlocklist") { packages: List<String> ->
    BlockerPrefs.saveBlocklist(context(), packages)
    // The app in front may have just become blocked (its open raced this mirror): evaluate it now.
    BlockerService.instance?.onRulesChanged()
  }
  Function("getBlocklist") { BlockerPrefs.loadBlocklist(context()).packages.sorted() }

  // One Wire.limit line per Limit (Group members resolved); the service keeps its own counters.
  Function("setLimits") { lines: List<String> ->
    BlockerPrefs.saveLimits(context(), lines)
    BlockerService.instance?.onRulesChanged()
  }
  // Streak shown on the block screen.
  Function("setStreak") { n: Int -> BlockerPrefs.setStreak(context(), n) }

  // "NORMAL" | "FOCUS" | "BEAST"; Focus/Beast take away Continue on the block screen.
  Function("setMode") { mode: String -> BlockerPrefs.setMode(context(), Mode.valueOf(mode)) }

  // Exempt apps (#54): the owner's additions replace the stored list; discovery is read on the device.
  Function("setExemptApps") { packages: List<String> ->
    BlockerPrefs.saveExemptOwner(context(), packages)
    ExemptResolver.invalidate()
  }
  // "UPI\t<pkg>", "DIALER\t<pkg>", "SMS\t<pkg>" lines found at runtime; the app merges them with the bundled list.
  Function("getDiscoveredExempt") { ExemptResolver.discoveredLines(context()) }
}

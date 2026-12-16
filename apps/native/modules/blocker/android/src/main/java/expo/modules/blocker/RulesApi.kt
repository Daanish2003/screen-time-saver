package expo.modules.blocker

import android.content.Context
import app.screentimesaver.rules.BridgeInput
import app.screentimesaver.rules.HabitGate
import app.screentimesaver.rules.Limit
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Blocklist, Limits, Streak and the Focus mode flag: what the service enforces. Lines are [app.screentimesaver.rules.Wire] JSON. */
internal fun ModuleDefinitionBuilder.rulesApi(context: () -> Context) {
  // Replaces the Blocklist; mirrored to SharedPreferences where the service reads it.
  // Malformed input (bad package name) rejects the whole call and returns false; the stored list stays as it was.
  Function("setBlocklist") { packages: List<String> ->
    val clean = BridgeInput.packages(packages) ?: return@Function false
    BlockerPrefs.saveBlocklist(context(), clean)
    // The app in front may have just become blocked (its open raced this mirror): evaluate it now.
    BlockerService.instance?.onRulesChanged()
    true
  }
  Function("getBlocklist") { BlockerPrefs.loadBlocklist(context()).packages.sorted() }

  // Replaces the Sites (bare domains, subdomains included). Malformed input rejects the whole call.
  Function("setSites") { domains: List<String> ->
    val clean = BridgeInput.sites(domains) ?: return@Function false
    BlockerPrefs.saveSites(context(), clean)
    true
  }
  Function("getSites") { BlockerPrefs.loadSites(context()).sorted() }

  // One Wire.limit line per Limit (Group members resolved); the service keeps its own counters.
  Function("setLimits") { lines: List<String> ->
    val clean = BridgeInput.lines(lines, Limit::parse) ?: return@Function false
    BlockerPrefs.saveLimits(context(), clean)
    BlockerService.instance?.onRulesChanged()
    true
  }
  // One Wire.habitGate line per gated Block; re-mirrored whenever a Habit is logged so the app in front is re-evaluated at once.
  Function("setHabitGates") { lines: List<String> ->
    val clean = BridgeInput.lines(lines, HabitGate::parse) ?: return@Function false
    BlockerPrefs.saveHabitGates(context(), clean)
    BlockerService.instance?.onRulesChanged()
    true
  }
  // Streak shown on the block screen.
  Function("setStreak") { n: Int -> BlockerPrefs.setStreak(context(), n) }

  // "NORMAL" | "FOCUS" | "BEAST"; Focus/Beast take away Continue on the block screen.
  // Exempt apps (#54): the owner's additions replace the stored list; discovery is read on the device.
  Function("setExemptApps") { packages: List<String> ->
    BlockerPrefs.saveExemptOwner(context(), packages)
    ExemptResolver.invalidate()
  }
  // "UPI\t<pkg>", "DIALER\t<pkg>", "SMS\t<pkg>" lines found at runtime; the app merges them with the bundled list.
  Function("getDiscoveredExempt") { ExemptResolver.discoveredLines(context()) }

  Function("setMode") { mode: String ->
    val m = BridgeInput.mode(mode) ?: return@Function false
    BlockerPrefs.setMode(context(), m)
    true
  }
}

package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS-facing API. The decision logic lives in the plain-Kotlin rules engine, not here. */
class BlockerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Blocker")

    // Replaces the Blocklist; mirrored to SharedPreferences where the service reads it.
    Function("setBlocklist") { packages: List<String> -> BlockerPrefs.saveBlocklist(context, packages) }
    Function("getBlocklist") { BlockerPrefs.loadBlocklist(context).packages.sorted() }

    Function("isServiceEnabled") { BlockerPrefs.isServiceEnabled(context) }
    Function("openAccessibilitySettings") {
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // Recorded Block outcomes, newest last, as "<epochMillis> <package> <OUTCOME>".
    Function("getBlockEvents") { BlockerPrefs.events(context).map { it.toLine() } }
  }
}

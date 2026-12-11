package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// SPIKE (throwaway): the JS-facing API used by the spike test screens.
class BlockerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Blocker")

    Function("isServiceEnabled") { BlockerPrefs.isServiceEnabled(context) }

    Function("openAccessibilitySettings") {
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // Where Android 13+ hides "Allow restricted settings" for sideloaded apps.
    Function("openAppDetails") {
      context.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    Function("setConfig") { blocklist: List<String>, mode: String -> BlockerPrefs.save(context, blocklist, mode) }
    Function("getEvents") { BlockerPrefs.events(context) }
    Function("clearEvents") { BlockerPrefs.clearEvents(context) }
    Function("grantPass") { pkg: String, minutes: Int -> BlockerPrefs.grantPass(context, pkg, minutes) }

    Function("goHome") {
      val svc = BlockerService.instance
      if (svc != null) {
        svc.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME)
      } else {
        context.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
  }
}

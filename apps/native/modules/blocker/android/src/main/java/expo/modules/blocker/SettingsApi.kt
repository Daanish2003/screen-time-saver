package expo.modules.blocker

import android.content.Context
import app.screentimesaver.rules.BridgeInput
import app.screentimesaver.rules.NudgeSettings
import app.screentimesaver.rules.PassSettings
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Settings mirrored for the service, the Sunday report, and the small key/value store. */
internal fun ModuleDefinitionBuilder.settingsApi(context: () -> Context) {
  // Nudge toggle and thresholds.
  Function("setNudgeSettings") { enabled: Boolean, continuousMinutes: Int, opensPerHour: Int ->
    BlockerPrefs.setNudgeSettings(context(), NudgeSettings(enabled, continuousMinutes, opensPerHour))
  }
  // Pass length (min), daily cap per app, block-screen countdown (s); clamped to sane ranges natively.
  Function("setPassSettings") { passMinutes: Int, dailyCap: Int, countdownSeconds: Int ->
    BlockerPrefs.setPassSettings(context(), PassSettings(passMinutes, dailyCap, countdownSeconds))
  }

  // Sunday report notification (armed on open; toggled from Settings).
  Function("scheduleSundayReport") { SundayReport.schedule(context()) }
  Function("setSundayReportEnabled") { enabled: Boolean -> SundayReport.setEnabled(context(), enabled) }
  Function("isSundayReportEnabled") { SundayReport.isEnabled(context()) }

  // Home screen widget: a wire.widget line (Streak, Level, today's time); the widget redraws at once.
  Function("setNextUpWidget") { label: String, streak: Int, day: String -> BlockerPrefs.saveNextUp(context(), label, streak, day) }
  Function("setWidgetSummary") { line: String -> BlockerPrefs.saveWidgetSummary(context(), line) }

  // Small key/value store in the same SharedPreferences (onboarding flag, Unprotected gaps).
  Function("getItem") { key: String ->
    BridgeInput.key(key)?.let { BlockerPrefs.getItem(context(), it) }
  }
  Function("setItem") { key: String, value: String ->
    val k = BridgeInput.key(key)
    val v = BridgeInput.value(value)
    if (k == null || v == null) return@Function false
    BlockerPrefs.setItem(context(), k, v)
    true
  }
}

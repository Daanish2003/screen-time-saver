package expo.modules.blocker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Handles the Nudge notification actions; the decisions are made by the rules engine. */
class NudgeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pkg = intent.getStringExtra(NudgeNotifier.EXTRA_PKG) ?: return
    val nudges = BlockerPrefs.nudges(context)
    when (intent.action) {
      NudgeNotifier.ACTION_BLOCK -> {
        val until = nudges.accept(pkg)
        BlockerLog.i(context, "nudge_accepted pkg=$pkg until=$until")
        if (until != null) BlockerService.instance?.onNudgeBlock(pkg)
      }
      NudgeNotifier.ACTION_DISMISS -> {
        nudges.dismiss(pkg)
        BlockerLog.i(context, "nudge_dismissed pkg=$pkg")
      }
    }
    NudgeNotifier.cancel(context, pkg)
  }
}

package expo.modules.blocker

import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import app.screentimesaver.rules.Decision
import app.screentimesaver.rules.LimitOver
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.OverKind
import app.screentimesaver.rules.PassSettings
import app.screentimesaver.rules.REASON_CHIPS

/** What the owner can do on the block screen; the service decides what each means. */
interface BlockScreenActions {
  fun continueWith(pkg: String, reason: String)
  fun goBack(pkg: String)
  fun emergencyExit()
  /** "I'm paying: pause 60 s": suspends all blocking for 60 seconds. */
  fun startPaymentMode()
}

/** Presents the block screen: why it is up, the cost of continuing, the countdown, the reason chips. */
class BlockScreen(
  private val context: Context,
  private val host: OverlayHost,
  private val settings: () -> PassSettings,
  private val actions: BlockScreenActions,
) {
  fun show(d: Decision.Block) {
    val pkg = d.pkg
    val canContinue = d.canContinue
    host.remove()
    val root = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#1a0b0b"))
      setPadding(64, 64, 64, 64)
      addView(TextView(context).apply {
        text = if (d.timed) "Blocked for 30 min" else if (d.over != null) "Limit reached" else if (d.scheduled) "Scheduled block" else "This app is blocked"
        setTextColor(Color.WHITE)
        textSize = 24f
      })
      // Cost reframe: how far over, then the Streak, Passes used today and opens this week.
      d.over?.let { o ->
        addView(TextView(context).apply {
          text = overText(o)
          setTextColor(Color.parseColor("#ff8a80"))
          textSize = 20f
          contentDescription = "cost_over"
        })
      }
      listOf(
        "cost_streak" to "Streak: ${d.streak} day${if (d.streak == 1) "" else "s"}",
        "cost_passes" to "Passes used today: ${d.passesToday} of ${settings().sanitized().dailyCap}",
        "cost_opens" to "Opens this week: ${d.opensThisWeek}",
      ).forEach { (desc, label) ->
        addView(TextView(context).apply {
          text = label
          setTextColor(Color.LTGRAY)
          textSize = 16f
          contentDescription = desc
        })
      }
    }
    val countdown = TextView(context).apply {
      setTextColor(Color.LTGRAY)
      textSize = 16f
      contentDescription = "countdown"
    }
    val chips = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    REASON_CHIPS.forEach { reason ->
      chips.addView(Button(context).apply {
        text = reason
        contentDescription = "chip_$reason"
        setOnClickListener { actions.continueWith(pkg, reason) }
      })
    }
    if (canContinue) {
      root.addView(countdown)
      root.addView(chips)
    }
    if (d.mode == Mode.BEAST) {
      root.addView(TextView(context).apply {
        text = "Beast Mode: no early end"
        setTextColor(Color.LTGRAY)
      })
    }
    // Only a running Beast Mode session has an emergency exit; a Beast Schedule ends with its window.
    if (BlockerPrefs.sessions(context).active()?.mode == Mode.BEAST) {
      root.addView(Button(context).apply {
        text = "Emergency exit"
        contentDescription = "emergency_exit"
        setOnClickListener { actions.emergencyExit() }
      })
    }
    root.addView(Button(context).apply {
      text = "I'm paying: pause 60 s"
      contentDescription = "payment_mode"
      setOnClickListener { actions.startPaymentMode() }
    })
    root.addView(Button(context).apply {
      text = "Go back"
      contentDescription = "go_back"
      setOnClickListener { actions.goBack(pkg) }
    })
    host.show(root)
    // Timestamped by logcat; scripts/measure-block-latency.sh reads this line.
    BlockerLog.i(context, "block_shown pkg=$pkg canContinue=$canContinue")
    if (canContinue) {
      var left = settings().sanitized().countdownSeconds
      val tick = object : Runnable {
        override fun run() {
          if (!host.isCurrent(root)) return
          if (left > 0) {
            countdown.text = "Wait $left s to continue"
            left--
            host.postDelayed(this, 1000)
          } else {
            countdown.text = "Why are you opening it?"
            chips.visibility = View.VISIBLE
            BlockerLog.i(context, "chips_shown pkg=$pkg")
          }
        }
      }
      host.post(tick)
    }
  }

  private fun overText(o: LimitOver): String = when (o.kind) {
    OverKind.MINUTES ->
      if (o.amount == 0) "You've used your ${o.limit} min for today" else "${o.amount} min over your ${o.limit} min limit"
    OverKind.OPENS -> "${o.amount} open${if (o.amount == 1) "" else "s"} over your ${o.limit} opens a day"
    OverKind.PER_OPEN -> "${o.amount} min over your ${o.limit} min per open"
  }
}

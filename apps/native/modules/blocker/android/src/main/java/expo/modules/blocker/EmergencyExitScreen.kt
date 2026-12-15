package expo.modules.blocker

import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.view.MotionEvent
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import app.screentimesaver.rules.EmergencyExitGate
import app.screentimesaver.rules.Mode

/**
 * Beast Mode emergency exit as native views in the overlay: hold the button for 30 seconds, then type
 * the phrase. The hold/phrase rules live in the rules engine's [EmergencyExitGate].
 */
class EmergencyExitScreen(
  private val context: Context,
  private val host: OverlayHost,
  /** The owner backed out: take the overlay down and look at the app in front again. */
  private val onCancel: () -> Unit,
) {
  /** Returns false when no Beast Mode session is running. */
  fun show(): Boolean {
    if (BlockerPrefs.sessions(context).active()?.mode != Mode.BEAST) return false
    host.post { build() }
    return true
  }

  private fun build() {
    host.remove()
    val gate = EmergencyExitGate(SystemClock)
    val root = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#1a0b0b"))
      setPadding(64, 64, 64, 64)
    }
    fun label(t: String, size: Float = 16f) = TextView(context).apply {
      text = t
      setTextColor(Color.WHITE)
      textSize = size
    }
    root.addView(label("Emergency exit", 24f))
    root.addView(label("Hold the button for 30 seconds, then type the phrase shown below to leave Beast Mode. It is new each time."))
    val progress = ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal).apply { max = 1000 }
    val phrase = EditText(context).apply {
      hint = gate.phrase
      setTextColor(Color.WHITE)
      setHintTextColor(Color.GRAY)
      contentDescription = "emergency_phrase"
      isEnabled = false
      setSingleLine()
    }
    val exit = Button(context).apply {
      text = "Exit Beast Mode"
      contentDescription = "emergency_confirm"
      isEnabled = false
    }
    val hold = Button(context).apply {
      text = "Hold for 30 seconds"
      contentDescription = "emergency_hold"
      setOnTouchListener { v, ev ->
        when (ev.actionMasked) {
          MotionEvent.ACTION_DOWN -> gate.pressDown()
          MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
            gate.release()
            v.performClick()
          }
        }
        true
      }
    }
    phrase.addTextChangedListener(object : android.text.TextWatcher {
      override fun afterTextChanged(s: android.text.Editable?) { exit.isEnabled = gate.canExit(s?.toString().orEmpty()) }
      override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
      override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
    })
    exit.setOnClickListener {
      if (!gate.canExit(phrase.text.toString())) return@setOnClickListener
      if (BlockerPrefs.sessions(context).emergencyExit()) {
        BlockerLog.i(context, "emergency_exit_done")
        FocusCoordinator.sessionChanged(context)
      }
    }
    root.addView(hold)
    root.addView(progress)
    root.addView(phrase)
    root.addView(exit)
    root.addView(Button(context).apply {
      text = "Cancel"
      contentDescription = "emergency_cancel"
      setOnClickListener { onCancel() }
    })
    host.show(root, softInputResize = true)
    BlockerLog.i(context, "emergency_exit_shown")
    val tick = object : Runnable {
      override fun run() {
        if (!host.isCurrent(root)) return
        progress.progress = (gate.progress() * 1000).toInt()
        if (gate.holdComplete() && !phrase.isEnabled) {
          phrase.isEnabled = true
          hold.text = "Held. Now type the phrase"
          BlockerLog.i(context, "emergency_hold_complete")
        }
        host.postDelayed(this, 100)
      }
    }
    host.post(tick)
  }
}

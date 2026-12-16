package expo.modules.blocker

import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import app.screentimesaver.rules.BlockCopy
import app.screentimesaver.rules.BlockLinks
import app.screentimesaver.rules.BreathingStep
import app.screentimesaver.rules.Decision
import app.screentimesaver.rules.IntentNote
import app.screentimesaver.rules.LimitOver
import app.screentimesaver.rules.Mode
import app.screentimesaver.rules.OverKind
import app.screentimesaver.rules.PassSettings
import app.screentimesaver.rules.REASON_CHIPS

/** What the owner can do on the block screen; the service decides what each means. */
interface BlockScreenActions {
  fun continueWith(pkg: String, reason: String, note: String?)
  fun goBack(pkg: String)
  /** Opens the Urge log pre-filled with the blocked app. */
  fun logUrge(pkg: String)
  /** Opens the next due Habit. */
  fun doStarterVersion(pkg: String)
  fun emergencyExit()
  /** "I'm paying: pause 60 s": suspends all blocking for 60 seconds. */
  fun startPaymentMode()
}

/** Quest Map palette for the block screen, mirroring apps/native/theme/colors.ts (light and dark). */
private class BlockPalette(
  val background: Int, val text: Int, val textMuted: Int, val primary: Int, val onPrimary: Int,
  val border: Int, val danger: Int, val fox: Int, val foxBelly: Int, val foxInk: Int,
) {
  companion object {
    fun of(context: Context): BlockPalette {
      val dark = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
        Configuration.UI_MODE_NIGHT_YES
      fun c(h: String) = Color.parseColor(h)
      return if (dark) BlockPalette(c("#17130F"), c("#F6EDDC"), c("#BBAA92"), c("#F29A55"), c("#2B1606"), c("#43382B"), c("#F08178"), c("#F29A55"), c("#FBE3C6"), c("#17130F"))
      else BlockPalette(c("#FBF6EC"), c("#2B2118"), c("#6B5B49"), c("#E8772E"), c("#2B1606"), c("#E3D8C0"), c("#C23A32"), c("#E8772E"), c("#FFF1E0"), c("#2B2118"))
    }
  }
}

/** Mo the fox, drawn still; [fill] (0..1) swells it slightly when breathing in. Under reduced motion fill stays 0. */
private class FoxView(context: Context, private val p: BlockPalette) : View(context) {
  var fill = 0f
    set(v) { field = v; invalidate() }
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

  override fun onMeasure(w: Int, h: Int) {
    val px = (160 * resources.displayMetrics.density).toInt()
    setMeasuredDimension(px, px)
  }

  override fun onDraw(canvas: Canvas) {
    val grow = 1f + 0.08f * fill
    val k = width / 120f * grow
    canvas.translate(width * (1 - grow) / 2f, height * (1 - grow) / 2f)
    canvas.scale(k, k)
    paint.style = Paint.Style.FILL
    paint.color = p.fox
    canvas.drawPath(Path().apply { moveTo(16f, 14f); lineTo(40f, 36f); lineTo(22f, 52f); close() }, paint)
    canvas.drawPath(Path().apply { moveTo(104f, 14f); lineTo(80f, 36f); lineTo(98f, 52f); close() }, paint)
    canvas.drawOval(RectF(14f, 26f, 106f, 106f), paint)
    paint.color = p.foxBelly
    canvas.drawOval(RectF(32f, 64f, 88f, 104f), paint)
    paint.color = p.foxInk
    canvas.drawCircle(42f, 54f, 4f, paint)
    canvas.drawCircle(78f, 54f, 4f, paint)
    canvas.drawOval(RectF(55f, 60f, 65f, 68f), paint)
    paint.style = Paint.Style.STROKE
    paint.strokeWidth = 3f
    paint.strokeCap = Paint.Cap.ROUND
    canvas.drawPath(Path().apply { moveTo(54f, 72f); quadTo(60f, 75f, 66f, 72f) }, paint)
  }
}

/** Presents the block screen: breathing companion, calm copy, streak at stake, Go back, the breathing step, then Continue. */
class BlockScreen(
  private val context: Context,
  private val host: OverlayHost,
  private val settings: () -> PassSettings,
  private val actions: BlockScreenActions,
) {
  private fun dp(v: Int) = (v * context.resources.displayMetrics.density).toInt()

  /** Android's "Remove animations" (animator scale 0) is the reduced-motion signal. */
  private fun reducedMotion(): Boolean =
    Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

  private fun label(text: String, sp: Float, color: Int, desc: String? = null, bold: Boolean = false) =
    TextView(context).apply {
      this.text = text
      textSize = sp
      setTextColor(color)
      gravity = Gravity.CENTER
      if (bold) setTypeface(typeface, Typeface.BOLD)
      if (desc != null) contentDescription = desc
      setPadding(0, dp(4), 0, dp(4))
    }

  private fun button(p: BlockPalette, text: String, desc: String, primary: Boolean, onClick: () -> Unit) =
    Button(context).apply {
      this.text = text
      isAllCaps = false
      textSize = 16f
      contentDescription = desc
      minimumHeight = dp(52)
      setTextColor(if (primary) p.onPrimary else p.text)
      background = GradientDrawable().apply {
        cornerRadius = dp(26).toFloat()
        if (primary) setColor(p.primary) else { setColor(Color.TRANSPARENT); setStroke(dp(2), p.border) }
      }
      layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        .apply { topMargin = dp(8) }
      setOnClickListener { onClick() }
    }

  fun show(d: Decision.Block) {
    val pkg = d.pkg
    val canContinue = d.canContinue
    val isSite = pkg in BlockerPrefs.loadSites(context)
    val p = BlockPalette.of(context)
    val reduced = reducedMotion()
    host.remove()
    val fox = FoxView(context, p).apply {
      contentDescription = "Mo the fox, breathing calmly"
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
    }
    val column = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(24), dp(48), dp(24), dp(32))
      addView(fox)
      addView(label(if (d.timed) "Blocked for 30 min" else if (d.over != null) "Limit reached" else if (d.gated) "Locked until your Habit is done" else if (d.scheduled) "Scheduled block" else if (isSite) "This site is blocked" else "This app is blocked", 24f, p.text, bold = true))
      addView(label(if (d.gated) BlockCopy.GATED else BlockCopy.CALM, 16f, p.textMuted))
      // Cost reframe: how far over, the streak at stake, then Passes used today and opens this week.
      d.over?.let { o -> addView(label(overText(o), 18f, p.danger, "cost_over")) }
      addView(label(BlockCopy.streakAtStake(d.streak), 18f, p.primary, "cost_streak", bold = true))
      listOf(
        "cost_passes" to "Passes used today: ${d.passesToday} of ${settings().sanitized().dailyCap}",
        "cost_opens" to "Opens this week: ${d.opensThisWeek}",
      ).filter { !(isSite && it.first == "cost_opens") }.forEach { (desc, text) -> addView(label(text, 14f, p.textMuted, desc)) }
    }
    val root = ScrollView(context).apply {
      isFillViewport = true
      setBackgroundColor(p.background)
      addView(column, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }
    // Go back is the primary action and comes first.
    column.addView(button(p, "Go back", "go_back", true) { actions.goBack(pkg) })
    // Secondary links into the app (SPEC-v3 section 6): quieter than Go back.
    column.addView(button(p, BlockLinks.LOG_URGE_LABEL, "log_urge", false) { actions.logUrge(pkg) })
    column.addView(button(p, BlockLinks.STARTER_LABEL, "do_starter", false) { actions.doStarterVersion(pkg) })

    val breathing = label("", 16f, p.textMuted, "countdown")
    val chips = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
    // Optional intent note: leave it empty to skip. It stays on the device and returns when the Pass ends.
    val note = EditText(context).apply {
      hint = "What will you do in this app? (optional)"
      contentDescription = "intent_note"
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      filters = arrayOf(android.text.InputFilter.LengthFilter(IntentNote.MAX_CHARS))
      setTextColor(p.text)
      setHintTextColor(p.textMuted)
      textSize = 16f
    }
    chips.addView(note)
    REASON_CHIPS.forEach { reason ->
      chips.addView(button(p, reason, "chip_$reason", false) { actions.continueWith(pkg, reason, note.text?.toString()) })
    }
    if (canContinue) {
      column.addView(breathing)
      column.addView(chips)
    }
    if (d.mode == Mode.BEAST) column.addView(label("Beast Mode: no early end", 14f, p.textMuted))
    // Only a running Beast Mode session has an emergency exit; a Beast Schedule ends with its window.
    if (BlockerPrefs.sessions(context).active()?.mode == Mode.BEAST) {
      column.addView(button(p, "Emergency exit", "emergency_exit", false) { actions.emergencyExit() })
    }
    // Always visible, whatever the mode.
    column.addView(button(p, "I'm paying: pause 60 s", "payment_mode", false) { actions.startPaymentMode() })
    column.addView(label(BlockCopy.NEVER_BLOCKED, 13f, p.textMuted, "never_blocked"))
    host.show(root)
    // Timestamped by logcat; scripts/measure-block-latency.sh reads this line.
    BlockerLog.i(context, "block_shown pkg=$pkg canContinue=$canContinue")
    if (canContinue) {
      val step = BreathingStep(settings().sanitized().countdownSeconds)
      val start = SystemClock.elapsedRealtime()
      val tick = object : Runnable {
        override fun run() {
          if (!host.isCurrent(root)) return
          val elapsed = SystemClock.elapsedRealtime() - start
          if (step.isDone(elapsed)) {
            fox.fill = 0f
            breathing.text = step.instruction(elapsed)
            chips.visibility = View.VISIBLE
            BlockerLog.i(context, "chips_shown pkg=$pkg")
            return
          }
          // A still companion under reduced motion; the text still guides the breath.
          if (!reduced) fox.fill = step.fillAt(elapsed)
          val text = "${step.instruction(elapsed)}  ${step.secondsLeft(elapsed)} s"
          if (breathing.text.toString() != text) breathing.text = text
          host.postDelayed(this, if (reduced) 1000L else 33L)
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

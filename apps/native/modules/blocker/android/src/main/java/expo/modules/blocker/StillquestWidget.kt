package expo.modules.blocker

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Home screen "Next up" widget: the next due Habit (or "Next habit") and its streak, mirrored by the
 * app through [BlockerPrefs.saveNextUp]. It never holds a Measurement value or journal text, a tap only
 * opens Today (no logging), and it redraws on a Habit log (the app mirrors) and at local midnight
 * (one inexact alarm, no permission). updatePeriodMillis is 0: there is no polling.
 * Colours come from res/values and res/values-night, so light and dark follow the system.
 */
class StillquestWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    val views = render(context)
    appWidgetIds.forEach { manager.updateAppWidget(it, views) }
    scheduleMidnight(context)
  }

  override fun onEnabled(context: Context) = scheduleMidnight(context)

  override fun onDisabled(context: Context) {
    alarms(context).cancel(midnightIntent(context))
  }

  companion object {
    private const val MIDNIGHT = "expo.modules.blocker.WIDGET_MIDNIGHT"

    /** Redraws every placed widget from the stored text; cheap no-op when none is placed. */
    fun refresh(context: Context) {
      val app = context.applicationContext
      val manager = AppWidgetManager.getInstance(app)
      val ids = manager.getAppWidgetIds(ComponentName(app, StillquestWidget::class.java))
      if (ids.isEmpty()) return
      val views = render(app)
      ids.forEach { manager.updateAppWidget(it, views) }
    }

    private fun alarms(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    private fun midnightIntent(c: Context): PendingIntent {
      val i = Intent(c, StillquestWidget::class.java).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, AppWidgetManager.getInstance(c)
          .getAppWidgetIds(ComponentName(c, StillquestWidget::class.java)))
      return PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /** One inexact alarm for the next local midnight; it needs no permission and re-arms on each update. */
    private fun scheduleMidnight(c: Context) {
      val cal = Calendar.getInstance().apply {
        add(Calendar.DAY_OF_YEAR, 1)
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 5); set(Calendar.MILLISECOND, 0)
      }
      alarms(c.applicationContext).set(AlarmManager.RTC, cal.timeInMillis, midnightIntent(c.applicationContext))
    }

    private fun render(context: Context): RemoteViews {
      val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
      // After midnight, before the app mirrors a new day, show the neutral text and no streak.
      val fresh = BlockerPrefs.nextUpDay(context) == today
      val label = if (fresh) BlockerPrefs.nextUpLabel(context) else null
      return RemoteViews(context.packageName, R.layout.sq_widget).apply {
        setTextViewText(R.id.sq_widget_name, label ?: context.getString(R.string.sq_widget_next_habit))
        val streak = if (fresh) BlockerPrefs.nextUpStreak(context) else 0
        setViewVisibility(R.id.sq_widget_streak_box, if (streak > 0) View.VISIBLE else View.GONE)
        setTextViewText(R.id.sq_widget_streak, streak.toString())
        // A tap opens Today (the app's root route); nothing is logged from the widget.
        val open = Intent(Intent.ACTION_VIEW, Uri.parse("stillquest:///")).setPackage(context.packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        setOnClickPendingIntent(
          R.id.sq_widget_root,
          PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
        )
      }
    }
  }
}

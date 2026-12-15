package expo.modules.blocker

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews
import app.screentimesaver.rules.WidgetSummary
import java.util.TimeZone

/**
 * Home screen widget: Streak, Level and today's time from the mirrored [WidgetSummary] (BlockerPrefs).
 * Colours come from res/values and res/values-night, so light and dark follow the system.
 */
class StillquestWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    val summary = BlockerPrefs.loadWidgetSummary(context)
    appWidgetIds.forEach { manager.updateAppWidget(it, render(context, summary)) }
  }

  companion object {
    /** Redraws every placed widget from the stored summary; cheap no-op when none is placed. */
    fun refresh(context: Context) {
      val app = context.applicationContext
      val manager = AppWidgetManager.getInstance(app)
      val ids = manager.getAppWidgetIds(ComponentName(app, StillquestWidget::class.java))
      if (ids.isEmpty()) return
      val views = render(app, BlockerPrefs.loadWidgetSummary(app))
      ids.forEach { manager.updateAppWidget(it, views) }
    }

    private fun render(context: Context, s: WidgetSummary): RemoteViews {
      val now = System.currentTimeMillis()
      val offset = TimeZone.getDefault().getOffset(now).toLong()
      return RemoteViews(context.packageName, R.layout.sq_widget).apply {
        setTextViewText(R.id.sq_widget_streak, s.streak.toString())
        setTextViewText(R.id.sq_widget_level, s.level.toString())
        setTextViewText(R.id.sq_widget_today, WidgetSummary.formatTime(s.todayAt(now, offset)))
        context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
          val tap = PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
          setOnClickPendingIntent(R.id.sq_widget_root, tap)
        }
      }
    }
  }
}

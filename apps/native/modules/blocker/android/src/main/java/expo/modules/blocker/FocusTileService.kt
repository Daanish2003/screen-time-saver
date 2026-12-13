package expo.modules.blocker

import android.content.ComponentName
import android.content.Context
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import app.screentimesaver.rules.Mode

/** Quick Settings tile: one tap starts a 25-minute Focus Session, works with the app closed. */
class FocusTileService : TileService() {
  override fun onStartListening() = render()

  override fun onClick() {
    val sessions = BlockerPrefs.sessions(this)
    if (sessions.active() == null) {
      sessions.start(Mode.FOCUS, DEFAULT_MINUTES)
      FocusCoordinator.sessionChanged(this)
    }
    render()
  }

  private fun render() {
    val tile = qsTile ?: return
    val s = BlockerPrefs.sessions(this).active()
    tile.state = if (s != null) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
    tile.label = "Focus"
    tile.subtitle = when {
      s == null -> "Start $DEFAULT_MINUTES min"
      s.mode == Mode.BEAST -> "Beast Mode"
      else -> "Until ${java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(s.endMillis)}"
    }
    tile.updateTile()
  }

  companion object {
    const val DEFAULT_MINUTES = 25

    fun refresh(c: Context) {
      runCatching { requestListeningState(c, ComponentName(c, FocusTileService::class.java)) }
    }
  }
}

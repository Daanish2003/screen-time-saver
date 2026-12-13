package expo.modules.blocker

import android.content.Context

/** Tells the always-on pieces (service overlay, Quick Settings tile) that the session changed. */
object FocusCoordinator {
  fun sessionChanged(c: Context) {
    BlockerService.instance?.onSessionChanged()
    FocusTileService.refresh(c)
  }
}

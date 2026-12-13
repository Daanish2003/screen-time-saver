package expo.modules.blocker

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * JS-facing API: one native module named "Blocker" assembled from cohesive groups (RulesApi, SchedulesApi,
 * SessionsApi, QueuesApi, HealthApi, SettingsApi; the matching interfaces are in src/api.ts). The decision
 * logic lives in the plain-Kotlin rules engine, not here.
 */
class BlockerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("Blocker")
    val ctx = { context }
    rulesApi(ctx)
    schedulesApi(ctx)
    sessionsApi(ctx)
    queuesApi(ctx)
    healthApi(ctx)
    settingsApi(ctx)
  }
}

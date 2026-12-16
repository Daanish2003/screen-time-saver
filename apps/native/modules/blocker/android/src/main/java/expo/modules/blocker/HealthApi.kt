package expo.modules.blocker

import android.content.Context
import android.content.Intent
import android.provider.Settings
import app.screentimesaver.rules.BlockingStatus
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/** Whether blocking is on (service, Heartbeat, Usage access), the notifications about it, and device facts. */
internal fun ModuleDefinitionBuilder.healthApi(context: () -> Context) {
  Function("isServiceEnabled") { BlockerPrefs.isServiceEnabled(context()) }
  Function("startBlocking") { BlockerService.start(context()) }
  Function("reenableBlocking") {
    val c = context()
    val fix = (BlockerPrefs.status(c) as? BlockingStatus.Off)?.fix
    if (fix == BlockingStatus.Fix.SITE_VPN) {
      val consent = SiteVpnService.consentIntent(c)
      if (consent != null) c.startActivity(consent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) else SiteVpnService.start(c)
    } else if (fix != null) {
      if (fix.needsPermission) {
        c.startActivity(BlockingOffNotifier.fixIntent(c, fix).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } else {
        BlockerService.start(c)
      }
    }
  }
  Function("isOverlayGranted") { BlockerPrefs.isOverlayGranted(context()) }
  Function("openOverlaySettings") {
    val c = context()
    c.startActivity(BlockingOffNotifier.overlaySettingsIntent(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  Function("getHeartbeat") { BlockerPrefs.lastHeartbeat(context())?.toDouble() }
  Function("isUsageAccessGranted") { BlockerPrefs.isUsageAccessGranted(context()) }
  Function("openUsageAccessSettings") {
    context().startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  // Site blocking (local VPN, ADR 0001). The owner must accept the system VPN dialog once.
  Function("isSiteVpnConsented") { SiteVpnService.consentIntent(context()) == null }
  Function("isSiteBlockingOn") { SiteVpnService.instanceRunning }
  Function("requestSiteVpnConsent") {
    val c = context()
    SiteVpnService.consentIntent(c)?.let { c.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
  }
  // Tamper: the owner wants Site blocking on, its own Heartbeat, and the settings that can bypass it.
  Function("isSiteBlockingWanted") { BlockerPrefs.siteBlockingWanted(context()) }
  Function("getSiteVpnHeartbeat") { BlockerPrefs.lastVpnHeartbeat(context())?.toDouble() }
  // "off", "opportunistic" (Automatic) or "hostname" (a provider is set); null when unreadable.
  Function("getPrivateDnsMode") {
    runCatching { Settings.Global.getString(context().contentResolver, "private_dns_mode") }.getOrNull()
  }
  // Always-on VPN and "Block connections without VPN" can only be switched by the owner, in system settings.
  Function("openVpnSettings") {
    context().startActivity(Intent(Settings.ACTION_VPN_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
  Function("startSiteBlocking") {
    val c = context()
    BlockerPrefs.setItem(c, SiteVpnService.PREF_ENABLED, "1")
    SiteVpnService.start(c)
  }
  Function("stopSiteBlocking") {
    val c = context()
    BlockerPrefs.setItem(c, SiteVpnService.PREF_ENABLED, "0")
    SiteVpnService.stop(c)
  }
  // The status notification follows the real status; both calls just refresh it.
  Function("showBlockingOffNotification") { BlockingOffNotifier.refresh(context()) }
  Function("showSessionAlert") { BlockingOffNotifier.showSessionAlert(context()) }
  Function("cancelBlockingOffNotification") { BlockingOffNotifier.refresh(context()) }

  // Launchable apps as "<package>\t<label>", own app excluded.
  Function("getInstalledApps") { UsageReader.installedApps(context()) }
  // Foreground millis per package since local midnight, from UsageStats (needs Usage access).
  Function("getUsageTodayMs") { UsageReader.todayMs(context()) }
}

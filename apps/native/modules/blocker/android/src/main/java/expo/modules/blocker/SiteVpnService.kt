package expo.modules.blocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.VpnService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.system.OsConstants
import app.screentimesaver.rules.DnsPacket
import app.screentimesaver.rules.RulesEngine
import app.screentimesaver.rules.SiteDecision
import app.screentimesaver.rules.StreakSource
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.concurrent.Executors

/**
 * The local VPN that blocks Sites (SPEC-v5, ADR 0001). Only DNS enters the tunnel: the one route is the
 * virtual DNS server address, so every other packet bypasses it and no TCP stack is needed. Each query is
 * decided by [RulesEngine.onSiteRequest]; a blocked name gets NXDOMAIN (the connection fails), an allowed
 * one is relayed to the real resolver on a socket that skips the VPN ([protect]). Only domain names are
 * read; nothing is stored or logged. Exempt apps are left out of the VPN entirely.
 *
 * Which app asked comes from [ConnectivityManager.getConnectionOwnerUid]; a request counts as "in front"
 * when that app is the one [BlockerService] sees in front. If the owner cannot be resolved it counts as
 * in front (fail towards showing the block screen).
 */
class SiteVpnService : VpnService() {
  @Volatile private var tun: ParcelFileDescriptor? = null
  @Volatile private var running = false
  private var reader: Thread? = null
  private val relay = Executors.newFixedThreadPool(4)
  private val beatHandler = Handler(Looper.getMainLooper())
  private val beat = object : Runnable {
    override fun run() {
      if (!running) return
      BlockerPrefs.writeVpnHeartbeat(this@SiteVpnService)
      beatHandler.postDelayed(this, HEARTBEAT_MS)
    }
  }
  private val engine by lazy {
    RulesEngine(SystemClock, BlockerPrefs.Passes(this), BlockerPrefs.Counters(this), StreakSource { BlockerPrefs.streak(this) }, { BlockerPrefs.passSettings(this) })
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopVpn(byOwner = true)
      return START_NOT_STICKY
    }
    startForegroundNotification()
    if (!running && !begin()) {
      stopSelf()
      return START_NOT_STICKY
    }
    return START_STICKY
  }

  private fun startForegroundNotification() {
    val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "Site blocking", NotificationManager.IMPORTANCE_MIN))
    val n = Notification.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setContentTitle("Site blocking is on")
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, n)
    }
  }

  private fun begin(): Boolean {
    // Nothing happens until the owner has accepted the system VPN dialog.
    if (VpnService.prepare(this) != null) return false
    val upstream = upstreamDns()
    val builder = Builder()
      .setSession("Stillquest")
      .addAddress(CLIENT_ADDR, 32)
      .addDnsServer(DNS_ADDR)
      .addRoute(DNS_ADDR, 32)
      .setBlocking(true)
    // Exempt apps (UPI, dialer, SMS, the owner's additions) and this app stay outside the filter.
    (ExemptResolver.exempt(this) + packageName).forEach { runCatching { builder.addDisallowedApplication(it) } }
    val fd = runCatching { builder.establish() }.getOrNull() ?: return false
    tun = fd
    running = true
    instanceRunning = true
    BlockerLog.i(this, "site_vpn_started")
    BlockerPrefs.writeVpnHeartbeat(this)
    beatHandler.post(beat)
    BlockingOffNotifier.refresh(this)
    reader = Thread({ readLoop(fd, upstream) }, "site-vpn").also { it.start() }
    return true
  }

  private fun upstreamDns(): InetAddress {
    val cm = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
    val fromNetwork = runCatching {
      cm.getLinkProperties(cm.activeNetwork)?.dnsServers?.firstOrNull { it.address.size == 4 }
    }.getOrNull()
    return fromNetwork ?: InetAddress.getByName(FALLBACK_DNS)
  }

  private fun readLoop(fd: ParcelFileDescriptor, upstream: InetAddress) {
    val input = FileInputStream(fd.fileDescriptor)
    val output = FileOutputStream(fd.fileDescriptor)
    val buf = ByteArray(32767)
    try {
      while (running) {
        val n = input.read(buf)
        // -1: the tunnel was closed outside stopVpn (revoked, descriptor lost). Leave the loop so the
        // cleanup below records the gap; `continue` here would spin the CPU on a dead descriptor.
        if (n < 0) break
        if (n == 0) continue
        val packet = buf.copyOf(n)
        val query = DnsPacket.parseQuery(packet) ?: continue
        val reply = decide(packet, query)
        if (reply != null) {
          synchronized(output) { runCatching { output.write(reply) } }
        } else {
          relay.execute {
            val answer = forward(query.dns, upstream) ?: return@execute
            val out = DnsPacket.replyWith(packet, answer) ?: return@execute
            synchronized(output) { runCatching { output.write(out) } }
          }
        }
      }
    } catch (e: Exception) {
      // The tunnel was closed (stop, revoke): fall through to cleanup.
    }
    if (running) stopVpn()
  }

  /** The NXDOMAIN reply for a blocked name, or null to let the query through. */
  private fun decide(packet: ByteArray, q: DnsPacket.Query): ByteArray? {
    val sites = BlockerPrefs.loadSites(this)
    val schedules = BlockerPrefs.loadSchedules(this)
    val gates = BlockerPrefs.loadHabitGates(this)
    if (sites.isEmpty() && schedules.isEmpty() && gates.isEmpty()) return null
    val service = BlockerService.instance
    val requester = requesterPackages(q)
    // Exempt apps are also checked per query: the list may have changed since the VPN started.
    val fromExempt = requester != null && ExemptResolver.exempt(this).any { it in requester }
    // BlockerService down (accessibility/usage permission lost): nothing can show a screen, so inFront is false
    // and a listed Site is dropped (NXDOMAIN) silently, with no Block event. It still fails to load, which is
    // the safe side; the missing screen is accepted.
    val inFront = service != null && requesterIsInFront(requester, service.foregroundPackage())
    val decision = engine.onSiteRequest(
      q.name, sites, inFront, BlockerPrefs.mode(this),
      paused = BlockerPrefs.pause(this).isPaused(),
      paymentMode = BlockerPrefs.payment(this).isActive(),
      schedules = schedules,
      gates = gates,
      fromExempt = fromExempt,
    )
    return when (decision) {
      SiteDecision.Allow -> null
      // Fail the connection: no screen, no event.
      SiteDecision.Drop -> DnsPacket.nxdomainReply(packet)
      is SiteDecision.Show -> {
        service?.onSiteBlocked(decision.block)
        DnsPacket.nxdomainReply(packet)
      }
    }
  }

  /** Packages of the app that sent [q]; null when the owner cannot be resolved (older Android). */
  private fun requesterPackages(q: DnsPacket.Query): Set<String>? {
    if (Build.VERSION.SDK_INT < 29) return null
    val cm = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
    val uid = runCatching {
      cm.getConnectionOwnerUid(
        OsConstants.IPPROTO_UDP,
        InetSocketAddress(InetAddress.getByAddress(q.srcAddr), q.srcPort),
        InetSocketAddress(InetAddress.getByAddress(q.dstAddr), q.dstPort),
      )
    }.getOrDefault(-1)
    if (uid < 0) return null
    return packageManager.getPackagesForUid(uid)?.toSet()
  }

  private fun requesterIsInFront(requester: Set<String>?, front: String?): Boolean {
    if (front == null) return false
    return requester == null || front in requester
  }

  private fun forward(dns: ByteArray, upstream: InetAddress): ByteArray? =
    runCatching {
      DatagramSocket().use { s ->
        protect(s) // never route this socket back into the tunnel
        s.soTimeout = 4000
        s.send(DatagramPacket(dns, dns.size, upstream, 53))
        val resp = ByteArray(4096)
        val p = DatagramPacket(resp, resp.size)
        s.receive(p)
        resp.copyOf(p.length)
      }
    }.getOrNull()

  /**
   * [byOwner] is true only for the owner's own "turn off"; anything else (revoked, another VPN, tunnel lost)
   * leaves blocking off without being asked: record the gap and raise the Blocking-off notification.
   */
  private fun stopVpn(byOwner: Boolean = false) {
    val was = running
    instanceRunning = false
    running = false
    runCatching { tun?.close() }
    tun = null
    reader?.interrupt()
    reader = null
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
    beatHandler.removeCallbacks(beat)
    if (was) BlockerLog.i(this, "site_vpn_stopped")
    if (was && !byOwner && BlockerPrefs.siteBlockingWanted(this)) {
      BlockerPrefs.writeVpnHeartbeat(this) // last known-good moment
      BlockerPrefs.recordVpnGap(this)
      BlockingOffNotifier.refresh(this)
      if (BlockerPrefs.sessions(this).shouldAlertServiceDisabled()) BlockingOffNotifier.showSessionAlert(this)
    }
  }

  override fun onRevoke() {
    // Another VPN took over or the owner turned this one off in system settings.
    stopVpn()
  }

  override fun onDestroy() {
    running = false
    runCatching { tun?.close() }
    relay.shutdownNow()
    instanceRunning = false
    super.onDestroy()
  }

  companion object {
    /** Key in the small item store: the owner switched Site blocking on (restart it after boot). */
    const val PREF_ENABLED = "site_vpn_enabled"
    const val ACTION_STOP = "app.stillquest.action.STOP_SITE_VPN"
    private const val CHANNEL = "site_vpn"
    private const val NOTIFICATION_ID = 7101
    private const val CLIENT_ADDR = "10.111.222.1"
    private const val DNS_ADDR = "10.111.222.2"
    private const val HEARTBEAT_MS = 30_000L
    private const val FALLBACK_DNS = "1.1.1.1"

    @Volatile var instanceRunning = false

    /** Null when the system VPN consent was already given; otherwise the dialog intent to launch for a result. */
    fun consentIntent(c: Context): Intent? = VpnService.prepare(c)

    /** Restarts the VPN after boot if the owner had it on and the consent is still valid. */
    fun startIfEnabled(c: Context) {
      if (BlockerPrefs.getItem(c, PREF_ENABLED) == "1") start(c)
    }

    fun start(c: Context) {
      if (VpnService.prepare(c) != null) return
      runCatching { c.startForegroundService(Intent(c, SiteVpnService::class.java)) }
    }

    fun stop(c: Context) {
      runCatching { c.startService(Intent(c, SiteVpnService::class.java).setAction(ACTION_STOP)) }
    }
  }
}

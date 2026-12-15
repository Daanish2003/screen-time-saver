package app.screentimesaver.rules

/** Why an app is exempt; the Blocklist picker shows it as the disabled reason. */
enum class ExemptReason { BUNDLED, UPI, DIALER, SMS, OWNER }

/**
 * Exempt apps (ticket #54, SPEC-v2 section 4): payment, banking, wallet, phone and SMS apps are never
 * blocked and never counted toward Limits. The set is the union of the bundled list, apps found through
 * the `upi://pay` intent, the default dialer and SMS app (read at runtime) and the owner's additions.
 */
object ExemptApps {
    /**
     * Shipped with each release. Must equal packages/wire-fixtures/exempt-bundled.tsv (checked by a test);
     * every id there was confirmed against its Google Play listing, see the header of that file.
     */
    val BUNDLED: List<String> = listOf(
        "com.google.android.apps.nbu.paisa.user", // Google Pay
        "com.google.android.apps.walletnfcrel", // Google Wallet
        "com.phonepe.app", // PhonePe
        "net.one97.paytm", // Paytm
        "in.org.npci.upiapp", // BHIM
        "com.sbi.lotusintouch", // YONO SBI
        "com.csam.icici.bank.imobile", // ICICI iMobile
        "com.axis.mobile", // Axis Mobile
        "com.dreamplug.androidapp", // CRED
        "com.freecharge.android", // Freecharge
        "com.mobikwik_new", // MobiKwik
        "com.samsung.android.spay", // Samsung Wallet
        "com.google.android.dialer", // Phone by Google
        "com.google.android.apps.messaging", // Google Messages
    )

    fun merge(
        bundled: Collection<String> = BUNDLED,
        upiDiscovered: Collection<String> = emptyList(),
        defaultDialer: String? = null,
        defaultSms: String? = null,
        owner: Collection<String> = emptyList(),
    ): Set<String> = reasons(bundled, upiDiscovered, defaultDialer, defaultSms, owner).keys

    /** Package to the first source that made it exempt (bundled, then UPI, dialer, SMS, owner). */
    fun reasons(
        bundled: Collection<String> = BUNDLED,
        upiDiscovered: Collection<String> = emptyList(),
        defaultDialer: String? = null,
        defaultSms: String? = null,
        owner: Collection<String> = emptyList(),
    ): Map<String, ExemptReason> {
        val out = linkedMapOf<String, ExemptReason>()
        fun add(pkgs: Collection<String?>, why: ExemptReason) {
            for (p in pkgs) {
                val t = p?.trim()
                if (!t.isNullOrEmpty()) out.putIfAbsent(t, why)
            }
        }
        add(bundled, ExemptReason.BUNDLED)
        add(upiDiscovered, ExemptReason.UPI)
        add(listOf(defaultDialer), ExemptReason.DIALER)
        add(listOf(defaultSms), ExemptReason.SMS)
        add(owner, ExemptReason.OWNER)
        return out
    }
}

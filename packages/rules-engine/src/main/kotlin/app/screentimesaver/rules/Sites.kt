package app.screentimesaver.rules

/**
 * A Site is a domain plus all its subdomains: `reddit.com` covers `old.reddit.com`. No wildcards,
 * paths or keywords. Sites are stored as a bare lowercase domain with no `www.` prefix.
 */
object Sites {
    private val LABEL = Regex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")
    private val TLD = Regex("^([a-z]{2,63}|xn--[a-z0-9-]{1,59})$")

    /** True when [host] is [site] itself or any subdomain of it. */
    fun matches(site: String, host: String): Boolean {
        val h = host.trim().trimEnd('.').lowercase()
        return h == site || h.endsWith(".$site")
    }

    /**
     * The listed Site that covers [host], or null. The Site (not the host) is the key for Passes and Block events.
     * With overlapping Sites (`reddit.com` and `old.reddit.com`) the most specific, the longest, wins, so the key
     * does not depend on set order.
     */
    fun siteOf(sites: Set<String>, host: String): String? =
        sites.filter { matches(it, host) }.maxWithOrNull(compareBy<String> { it.length }.thenBy { it })

    fun matchesAny(sites: Set<String>, host: String): Boolean = sites.any { matches(it, host) }

    /** Reduces typed or pasted text (a bare domain or a full URL) to a Site domain, or null when it is not one. */
    fun normalize(input: String): String? {
        var s = input.trim().lowercase()
        s = s.substringAfter("://", s)
        s = s.substringBefore('/').substringBefore('?').substringBefore('#')
        s = s.substringAfterLast('@').substringBefore(':').trimEnd('.')
        if (s.startsWith("www.")) s = s.removePrefix("www.")
        if (s.length > 253) return null
        val labels = s.split('.')
        if (labels.size < 2) return null
        if (!labels.all { LABEL.matches(it) } || !TLD.matches(labels.last())) return null
        return s
    }
}

package app.screentimesaver.rules

/**
 * The little the local VPN needs of IPv4 + UDP + DNS: read the name a DNS query asks for, and build the
 * reply packet written back into the tunnel (a refusal for a blocked Site, or an upstream answer relayed
 * for an allowed one). Plain bytes, so it is tested on the JVM; the VPN only moves packets.
 */
object DnsPacket {
    private const val IP = 20
    private const val UDP = 8
    private const val HEADERS = IP + UDP

    class Query(val name: String, val srcAddr: ByteArray, val dstAddr: ByteArray, val srcPort: Int, val dstPort: Int, val dns: ByteArray)

    private fun u16(b: ByteArray, i: Int) = ((b[i].toInt() and 0xff) shl 8) or (b[i + 1].toInt() and 0xff)

    /** The query in an IPv4/UDP packet to port 53, or null for anything else (TCP, IPv6, responses, bad names). */
    fun parseQuery(packet: ByteArray): Query? {
        if (packet.size < HEADERS + 12) return null
        if (packet[0].toInt() and 0xf0 != 0x40 || packet[0].toInt() and 0x0f != 5) return null
        if (packet[9].toInt() != 17) return null
        val dstPort = u16(packet, 22)
        if (dstPort != 53) return null
        val dns = packet.copyOfRange(HEADERS, packet.size)
        if (dns[2].toInt() and 0x80 != 0) return null // a response
        if (u16(dns, 4) < 1) return null
        val name = readName(dns) ?: return null
        return Query(name, packet.copyOfRange(12, 16), packet.copyOfRange(16, 20), u16(packet, 20), dstPort, dns)
    }

    /** The first question's name, lowercase; null if it runs past the packet or is compressed (queries never are). */
    private fun readName(dns: ByteArray): String? {
        var i = 12
        val labels = ArrayList<String>()
        while (true) {
            if (i >= dns.size) return null
            val len = dns[i].toInt() and 0xff
            if (len == 0) break
            if (len > 63 || i + 1 + len > dns.size) return null
            labels.add(String(dns, i + 1, len, Charsets.ISO_8859_1).lowercase())
            i += 1 + len
        }
        return labels.joinToString(".").ifEmpty { null }
    }

    /** NXDOMAIN for [request], so the app fails fast instead of waiting on a timeout. */
    fun nxdomainReply(request: ByteArray): ByteArray? {
        parseQuery(request) ?: return null
        val dns = request.copyOfRange(HEADERS, request.size)
        dns[2] = (dns[2].toInt() or 0x80).toByte() // QR
        dns[3] = ((dns[3].toInt() and 0xf0) or 0x03).toByte() // RCODE 3, RA left as asked
        for (i in 6..11) dns[i] = 0 // no answers, authority or additional
        return replyWith(request, dns)
    }

    /** The IPv4/UDP packet carrying [dnsPayload] back to the sender of [request]. */
    fun replyWith(request: ByteArray, dnsPayload: ByteArray): ByteArray? {
        if (request.size < HEADERS) return null
        val len = HEADERS + dnsPayload.size
        val out = ByteArray(len)
        out[0] = 0x45
        out[2] = (len shr 8).toByte(); out[3] = len.toByte()
        out[8] = 64; out[9] = 17
        request.copyInto(out, 12, 16, 20) // source: who was asked
        request.copyInto(out, 16, 12, 16) // destination: who asked
        request.copyInto(out, 20, 22, 24) // source port 53
        request.copyInto(out, 22, 20, 22)
        val ul = UDP + dnsPayload.size
        out[24] = (ul shr 8).toByte(); out[25] = ul.toByte()
        dnsPayload.copyInto(out, HEADERS)
        var sum = 0
        for (i in 0 until IP step 2) sum += u16(out, i)
        while (sum shr 16 != 0) sum = (sum and 0xffff) + (sum shr 16)
        val c = sum.inv() and 0xffff
        out[10] = (c shr 8).toByte(); out[11] = c.toByte()
        return out // UDP checksum 0 = none, valid for IPv4
    }
}

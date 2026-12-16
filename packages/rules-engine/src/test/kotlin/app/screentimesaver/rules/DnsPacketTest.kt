package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

class DnsPacketTest {
    private val src = byteArrayOf(10, 0, 0, 1)
    private val dst = byteArrayOf(10, 0, 0, 2)

    private fun query(name: String, id: Int = 0x1234): ByteArray {
        val q = java.io.ByteArrayOutputStream()
        q.write(byteArrayOf((id shr 8).toByte(), id.toByte(), 1, 0, 0, 1, 0, 0, 0, 0, 0, 0))
        name.split('.').forEach { q.write(it.length); q.write(it.toByteArray()) }
        q.write(0)
        q.write(byteArrayOf(0, 1, 0, 1)) // A, IN
        return q.toByteArray()
    }

    /** An IPv4 + UDP packet carrying [payload] (checksums left zero: the parser does not check them). */
    private fun udp(payload: ByteArray, srcPort: Int = 40000, dstPort: Int = 53): ByteArray {
        val len = 20 + 8 + payload.size
        val p = ByteArray(len)
        p[0] = 0x45; p[2] = (len shr 8).toByte(); p[3] = len.toByte(); p[8] = 64; p[9] = 17
        src.copyInto(p, 12); dst.copyInto(p, 16)
        p[20] = (srcPort shr 8).toByte(); p[21] = srcPort.toByte()
        p[22] = (dstPort shr 8).toByte(); p[23] = dstPort.toByte()
        val ul = 8 + payload.size
        p[24] = (ul shr 8).toByte(); p[25] = ul.toByte()
        payload.copyInto(p, 28)
        return p
    }

    private fun u16(b: ByteArray, i: Int) = ((b[i].toInt() and 0xff) shl 8) or (b[i + 1].toInt() and 0xff)

    @Test
    fun readsTheQueriedNameFromAUdpDnsPacket() {
        val q = DnsPacket.parseQuery(udp(query("Old.Reddit.com")))
        assertNotNull(q)
        assertEquals("old.reddit.com", q.name)
        assertEquals(40000, q.srcPort)
        assertEquals(53, q.dstPort)
        assertContentEquals(src, q.srcAddr)
        assertContentEquals(dst, q.dstAddr)
    }

    @Test
    fun ignoresPacketsThatAreNotDnsQueries() {
        assertNull(DnsPacket.parseQuery(udp(query("a.com"), dstPort = 443)))
        assertNull(DnsPacket.parseQuery(ByteArray(10)))
        val tcp = udp(query("a.com")).also { it[9] = 6 }
        assertNull(DnsPacket.parseQuery(tcp))
        val response = udp(query("a.com")).also { it[30] = (it[30].toInt() or 0x80).toByte() }
        assertNull(DnsPacket.parseQuery(response))
    }

    @Test
    fun aTruncatedNameIsRefusedNotCrashed() {
        val bad = query("a.com").copyOf(14)
        assertNull(DnsPacket.parseQuery(udp(bad)))
    }

    @Test
    fun refusalReplyAnswersTheSameQuestionWithNxdomainAddressedBackToTheAsker() {
        val request = udp(query("reddit.com", id = 0xABCD))
        val reply = DnsPacket.nxdomainReply(request)
        assertNotNull(reply)
        assertContentEquals(dst, reply.copyOfRange(12, 16))
        assertContentEquals(src, reply.copyOfRange(16, 20))
        assertEquals(53, u16(reply, 20))
        assertEquals(40000, u16(reply, 22))
        assertEquals(0xABCD, u16(reply, 28))
        assertEquals(0x80, reply[30].toInt() and 0x80)
        assertEquals(3, reply[31].toInt() and 0x0f)
        assertEquals(1, u16(reply, 32)) // QDCOUNT kept
        assertEquals(0, u16(reply, 34)) // ANCOUNT
        assertEquals(request.size, reply.size)
    }

    @Test
    fun theReplyIPHeaderChecksumVerifies() {
        val reply = DnsPacket.nxdomainReply(udp(query("reddit.com")))!!
        var sum = 0
        for (i in 0 until 20 step 2) sum += u16(reply, i)
        while (sum shr 16 != 0) sum = (sum and 0xffff) + (sum shr 16)
        assertEquals(0xffff, sum)
    }

    @Test
    fun wrapsAnUpstreamAnswerForTheAskerKeepingItsPayload() {
        val request = udp(query("example.com"))
        val answer = byteArrayOf(0x12, 0x34, -0x80, 0, 0, 1, 0, 1)
        val packet = DnsPacket.replyWith(request, answer)!!
        assertContentEquals(answer, packet.copyOfRange(28, 28 + answer.size))
        assertEquals(28 + answer.size, packet.size)
        assertContentEquals(dst, packet.copyOfRange(12, 16))
    }
}

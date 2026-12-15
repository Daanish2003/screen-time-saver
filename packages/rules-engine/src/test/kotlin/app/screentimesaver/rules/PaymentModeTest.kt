package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PaymentModeTest {
    private val clock = FakeClock(1_000_000L)
    private val payment = PaymentMode(clock, InMemoryPaymentStore())
    private val engine = RulesEngine(clock)
    private val blocklist = Blocklist.of(listOf("com.x"))

    private fun decide(pkg: String = "com.x") =
        engine.onForegroundApp(pkg, blocklist, paymentMode = payment.isActive())

    @Test
    fun startPausesBlockingForSixtySeconds() {
        assertTrue(decide() is Decision.Block)
        assertTrue(payment.start())
        assertEquals(1_060_000L, payment.untilMillis())
        assertEquals(Decision.Allow, decide())
        clock.now += 59_999
        assertEquals(Decision.Allow, decide())
        assertFalse(payment.start()) // already on; no extension
    }

    @Test
    fun endsByItselfAndIsRecordedAsOneGap() {
        payment.start()
        clock.now += 60_000
        assertFalse(payment.isActive())
        assertTrue(decide() is Decision.Block)
        clock.now += 500_000
        assertFalse(payment.isActive())
        assertEquals(listOf(Gap(1_000_000L, 1_060_000L, Gap.PAYMENT)), payment.gaps())
    }

    @Test
    fun gapsCanBeRemovedOnceTaken() {
        payment.start()
        clock.now += 61_000
        payment.removeGaps(payment.gaps().size)
        assertEquals(emptyList(), payment.gaps())
    }

    @Test
    fun anOverlappingPassOutlastsPaymentModeAndKeepsAllowing() {
        engine.grantPass("com.x", Mode.NORMAL, "Bored") // 5 min Pass from 1_000_000
        clock.now += 10_000
        payment.start() // 1_010_000 .. 1_070_000
        clock.now = 1_070_000
        assertFalse(payment.isActive())
        assertEquals(Decision.Allow, decide()) // the Pass still holds
        assertEquals(listOf(Gap(1_010_000L, 1_070_000L, Gap.PAYMENT)), payment.gaps())
        clock.now = 1_000_000L + 5 * 60_000 + 1
        assertTrue(decide() is Decision.Block) // Pass over, nothing left to allow it
    }

    @Test
    fun paymentGapsKeepTheirKindThroughTheSharedJson() {
        val gaps = listOf(Gap(1, 2), Gap(3, 4, Gap.PAYMENT))
        assertEquals("""[{"start":1,"end":2},{"start":3,"end":4,"kind":"payment"}]""", Gaps.toJson(gaps))
        assertEquals(gaps, Gaps.parse(Gaps.toJson(gaps)))
    }
}

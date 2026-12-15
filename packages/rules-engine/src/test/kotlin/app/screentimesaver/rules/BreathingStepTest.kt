package app.screentimesaver.rules

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class BreathingStepTest {
    private val step = BreathingStep(10)

    @Test fun `done exactly when the configured seconds pass`() {
        assertFalse(step.isDone(9_999))
        assertTrue(step.isDone(10_000))
    }

    @Test fun `seconds left round up and never go negative`() {
        assertEquals(10, step.secondsLeft(0))
        assertEquals(10, step.secondsLeft(1))
        assertEquals(1, step.secondsLeft(9_500))
        assertEquals(0, step.secondsLeft(10_000))
        assertEquals(0, step.secondsLeft(50_000))
    }

    @Test fun `phases alternate every four seconds`() {
        assertEquals(BreathPhase.INHALE, step.phaseAt(0))
        assertEquals(BreathPhase.INHALE, step.phaseAt(3_999))
        assertEquals(BreathPhase.EXHALE, step.phaseAt(4_000))
        assertEquals(BreathPhase.INHALE, step.phaseAt(8_000))
    }

    @Test fun `fill rises on inhale and falls on exhale`() {
        assertEquals(0f, step.fillAt(0))
        assertEquals(0.5f, step.fillAt(2_000))
        assertEquals(1f, step.fillAt(4_000))
        assertEquals(0.5f, step.fillAt(6_000))
    }

    @Test fun `instruction guides the breath then asks why`() {
        assertEquals("Breathe in...", step.instruction(0))
        assertEquals("Breathe out...", step.instruction(5_000))
        assertEquals("Why are you opening it?", step.instruction(10_000))
    }

    @Test fun `zero seconds is done at once`() {
        assertTrue(BreathingStep(0).isDone(0))
    }

    @Test fun `gated copy does not offer a continue`() {
        assertTrue("continue" !in BlockCopy.GATED.lowercase())
    }

    @Test fun `streak at stake copy`() {
        assertEquals("Start a streak today", BlockCopy.streakAtStake(0))
        assertEquals("1 day streak at stake", BlockCopy.streakAtStake(1))
        assertEquals("12 day streak at stake", BlockCopy.streakAtStake(12))
    }
}

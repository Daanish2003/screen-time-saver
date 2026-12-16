import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { BreathingStepView } from "@/components/breathing-step";
import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { saveUrge, triggerList } from "@/lib/db/reset";
import { reporter } from "@/lib/log";
import { PRESET_TRIGGERS, RESET_COPY, type UrgeOutcome } from "@/lib/reset";
import { useInstalledLabels } from "@/lib/use-installed-labels";
import { spacing } from "@/theme";

type Step = "trigger" | "intensity" | "breathe" | "outcome" | "saved";

/** The 60-second Urge log: Trigger, intensity, breathing, then what happened. `?pkg=` pre-fills the blocked app, `?site=` the blocked Site. */
export default function Urge() {
  const { pkg, site } = useLocalSearchParams<{ pkg?: string; site?: string }>();
  const router = useRouter();
  const { labels, reload } = useInstalledLabels();
  useEffect(reload, [reload]);
  const [step, setStep] = useState<Step>("trigger");
  const [triggers, setTriggers] = useState<string[]>(PRESET_TRIGGERS);
  const [trigger, setTrigger] = useState("");
  const [intensity, setIntensity] = useState(3);
  const [outcome, setOutcome] = useState<UrgeOutcome | null>(null);
  const [breathed, setBreathed] = useState(false);
  const onBreathed = useCallback(() => setBreathed(true), []);

  useEffect(() => {
    triggerList().then(setTriggers).catch(reporter("urge-triggers"));
  }, []);

  const save = (o: UrgeOutcome) => {
    setOutcome(o);
    saveUrge({ trigger, intensity, outcome: o, note: null, pkg: pkg ?? null, site: site ?? null })
      .then(() => setStep("saved"))
      .catch(reporter("urge-save"));
  };

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Log an urge" }} />
      {pkg ? <QText tone="muted">From a blocked app: {labels[pkg] ?? pkg}</QText> : null}
      {site ? <QText tone="muted">From a blocked Site: {site}</QText> : null}

      {step === "trigger" && (
        <QCard style={{ gap: spacing.md }}>
          <QText variant="title" accessibilityRole="header">
            What set it off?
          </QText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {triggers.map((t) => (
              <QChip key={t} label={t} selected={trigger === t} onPress={() => setTrigger(t)} />
            ))}
          </View>
          <QInput placeholder="Or type your own" value={trigger} onChangeText={setTrigger} />
          <QButton label="Next" disabled={!trigger.trim()} onPress={() => setStep("intensity")} />
        </QCard>
      )}

      {step === "intensity" && (
        <QCard style={{ gap: spacing.md }}>
          <QText variant="title" accessibilityRole="header">
            How strong is it?
          </QText>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <QChip
                key={n}
                label={String(n)}
                selected={intensity === n}
                accessibilityLabel={`Intensity ${n} of 5`}
                onPress={() => setIntensity(n)}
              />
            ))}
          </View>
          <QButton label="Breathe" onPress={() => setStep("breathe")} />
        </QCard>
      )}

      {step === "breathe" && (
        <QCard style={{ gap: spacing.md }}>
          <BreathingStepView seconds={20} onDone={onBreathed} />
          <QButton
            label={breathed ? "Next" : "Skip"}
            variant={breathed ? "primary" : "ghost"}
            onPress={() => setStep("outcome")}
          />
        </QCard>
      )}

      {step === "outcome" && (
        <QCard style={{ gap: spacing.md }}>
          <QText variant="title" accessibilityRole="header">
            What happened?
          </QText>
          <QButton label="I resisted" onPress={() => save("resisted")} />
          <QButton label="I gave in" variant="secondary" onPress={() => save("gave_in")} />
        </QCard>
      )}

      {step === "saved" && (
        <QCard testID="urge-saved" variant="tinted" style={{ gap: spacing.md }}>
          <QText variant="title">
            {outcome === "resisted" ? RESET_COPY.resisted : RESET_COPY.gaveIn}
          </QText>
          <QButton label="Done" onPress={() => router.back()} />
        </QCard>
      )}
    </QScreen>
  );
}

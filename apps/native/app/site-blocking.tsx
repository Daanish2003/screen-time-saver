import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";

import { QButton, QCard, QScreen, QText } from "@/components/ui";
import { offerAlwaysOnPrompt, privateDnsWarning, BEAST_VPN_PROMPT, SITE_VPN_EXPLAINER, SITE_VPN_WARNINGS, siteVpnStep } from "@/lib/site-vpn";
import { parseSession } from "@/lib/focus";
import { spacing } from "@/theme";

import Blocker from "../modules/blocker";

/** Site blocking: the consent screen for the local VPN, then start and stop. Reached from the Blocking tab. */
export default function SiteBlocking() {
  const [consented, setConsented] = useState(false);
  const [on, setOn] = useState(false);
  const [dnsWarning, setDnsWarning] = useState<string | null>(null);

  // Coming back from the system VPN dialog lands here, so re-read on focus.
  const poll = useCallback(() => {
    setConsented(Blocker.isSiteVpnConsented());
    setOn(Blocker.isSiteBlockingOn());
    setDnsWarning(privateDnsWarning(Blocker.getPrivateDnsMode()));
  }, []);
  useFocusEffect(poll);

  const step = siteVpnStep(consented, on);
  const start = () => {
    Blocker.startSiteBlocking();
    // Turning blocking on while Beast Mode runs: ask for Always-on VPN now, as when Beast Mode starts.
    if (offerAlwaysOnPrompt(parseSession(Blocker.getSession()))) {
      Alert.alert(BEAST_VPN_PROMPT.title, BEAST_VPN_PROMPT.body, [
        { text: BEAST_VPN_PROMPT.skip, style: "cancel" },
        { text: BEAST_VPN_PROMPT.action, onPress: () => Blocker.openVpnSettings() },
      ]);
    }
    // The service takes a moment to come up.
    setTimeout(poll, 600);
  };
  const stop = () => {
    Blocker.stopSiteBlocking();
    setTimeout(poll, 600);
  };

  return (
    <QScreen pushed>
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          Block websites
        </QText>
        {SITE_VPN_EXPLAINER.map((line) => (
          <QText key={line}>{line}</QText>
        ))}
        {SITE_VPN_WARNINGS.map((line) => (
          <QText key={line} tone="muted">
            {line}
          </QText>
        ))}
        {dnsWarning ? (
          <QText testID="private-dns-warning" tone="danger">
            {dnsWarning}
          </QText>
        ) : null}
        <View style={{ gap: spacing.sm }}>
          <QText testID="site-vpn-status" tone="muted">
            {step === "on" ? "Website blocking is on." : "Website blocking is off."}
          </QText>
          {step === "consent" && (
            <QButton
              testID="site-vpn-allow"
              label="Allow the VPN"
              onPress={() => Blocker.requestSiteVpnConsent()}
            />
          )}
          {step === "start" && (
            <QButton testID="site-vpn-start" label="Turn on website blocking" onPress={start} />
          )}
          {step === "on" && (
            <QButton
              testID="site-vpn-stop"
              label="Turn off website blocking"
              variant="secondary"
              onPress={stop}
            />
          )}
        </View>
      </QCard>
    </QScreen>
  );
}

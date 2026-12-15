import { useState } from "react";
import { View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

import { QChip } from "@/components/ui";
import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import Apps from "./apps";
import Focus from "./focus";

const SECTIONS = [
  { key: "apps", label: "Apps" },
  { key: "focus", label: "Focus" },
] as const;

/** The Blocker tab: a switch between the Blocklist (Apps) and Focus Sessions, one screen each. */
export default function BlockerTab() {
  const insets = useSafeAreaInsets();
  const { colors } = useQuestTheme();
  const [section, setSection] = useState<(typeof SECTIONS)[number]["key"]>("apps");
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: "row",
          gap: spacing.sm,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
        }}
      >
        {SECTIONS.map((s) => (
          <QChip
            key={s.key}
            testID={`blocker-section-${s.key}`}
            label={s.label}
            selected={section === s.key}
            onPress={() => setSection(s.key)}
          />
        ))}
      </View>
      {/* The inner screens add the top inset themselves; it is already applied above. */}
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
        {section === "apps" ? <Apps /> : <Focus />}
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

import { ScrollView, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

import { QText } from "./text";

type Props = ViewProps & {
  /** Screen heading, exposed to TalkBack as a header. */
  title?: string;
  /** Right-aligned header content (e.g. an action). */
  headerRight?: React.ReactNode;
};

/** Quest Map screen: themed background, safe area, scroll and an optional heading. */
export function QScreen({ title, headerRight, children, style, ...props }: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useQuestTheme();
  return (
    <View
      style={[{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }, style]}
      {...props}
    >
      <ScrollView
        contentContainerStyle={{
          padding: spacing.xl,
          paddingBottom: spacing.xl + insets.bottom,
          gap: spacing.lg,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {title ? (
          <View
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
          >
            <QText variant="display" accessibilityRole="header">
              {title}
            </QText>
            {headerRight}
          </View>
        ) : null}
        {children}
      </ScrollView>
    </View>
  );
}

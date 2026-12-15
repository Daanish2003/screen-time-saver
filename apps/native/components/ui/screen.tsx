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
  /**
   * Set on screens pushed onto the stack: the navigation header already owns the safe area, the
   * title and the back button, so none of them are drawn here.
   */
  pushed?: boolean;
  /** Drawn over the scrolling content, pinned to the screen (e.g. a toast). */
  overlay?: React.ReactNode;
};

/** Quest Map screen: themed background, safe area, scroll and an optional heading. */
export function QScreen({
  title,
  headerRight,
  pushed = false,
  overlay,
  children,
  style,
  ...props
}: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useQuestTheme();
  return (
    <View
      style={[
        { flex: 1, backgroundColor: colors.background, paddingTop: pushed ? 0 : insets.top },
        style,
      ]}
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
        {pushed && headerRight ? (
          <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>{headerRight}</View>
        ) : null}
        {title && !pushed ? (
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
      {overlay}
    </View>
  );
}

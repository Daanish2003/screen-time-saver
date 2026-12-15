import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { useQuestTheme } from "@/theme/use-theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** The four tabs (SPEC-v3 section 7). Apps and Focus live inside the Blocker tab. */
const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Today", icon: "today" },
  { name: "blocking", title: "Blocker", icon: "shield" },
  { name: "insights", title: "Insights", icon: "stats-chart" },
  { name: "you", title: "You", icon: "person" },
];

/** Screens that exist as routes but are shown inside another tab, not in the bar. */
const HIDDEN = ["apps", "focus"];

export default function TabLayout() {
  const { colors } = useQuestTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        // Labels follow the system font size, capped so the bar does not break.
        tabBarLabelStyle: { fontSize: 12 },
        tabBarAllowFontScaling: true,
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarButtonTestID: `tab-${t.name}`,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} size={size} color={color} />,
          }}
        />
      ))}
      {HIDDEN.map((name) => (
        <Tabs.Screen key={name} name={name} options={{ href: null }} />
      ))}
    </Tabs>
  );
}

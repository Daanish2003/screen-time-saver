import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

import { useQuestTheme } from "@/theme/use-theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Home", icon: "home" },
  { name: "apps", title: "Apps", icon: "apps" },
  { name: "focus", title: "Focus", icon: "timer" },
  { name: "insights", title: "Insights", icon: "stats-chart" },
  { name: "you", title: "You", icon: "person" },
];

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
    </Tabs>
  );
}

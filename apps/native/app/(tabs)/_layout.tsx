import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";

import { AREAS_SETUP_KEY, nextOnboardingStep } from "@/lib/area-onboarding";

import { useQuestTheme } from "@/theme/use-theme";

import Blocker from "../../modules/blocker";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** The four tabs (SPEC-v3 section 7). Apps, Focus, Schedules and the rest open from the Blocker tab as pushed screens. */
const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Today", icon: "today" },
  { name: "blocking", title: "Blocker", icon: "shield" },
  { name: "progress", title: "Progress", icon: "stats-chart" },
  { name: "you", title: "You", icon: "person" },
];

export default function TabLayout() {
  const { colors } = useQuestTheme();
  // First run is decided before any tab renders, so Today never flashes under onboarding. The
  // Redirect replaces the tabs route, so back from onboarding leaves the app instead of landing
  // on an empty Today; the next launch picks up where the owner stopped.
  const blockerDone = Blocker.getItem("onboarded") === "1";
  const step = nextOnboardingStep({
    areasDone: Blocker.getItem(AREAS_SETUP_KEY) === "1" || blockerDone,
    blockerDone,
  });
  if (step === "areas") return <Redirect href="/onboarding-areas" />;
  if (step === "blocker") return <Redirect href="/onboarding" />;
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

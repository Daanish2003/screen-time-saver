// PROTOTYPE, THROWAWAY. Answers: "what should the block screen and the home dashboard look and feel like?"
// Route: /prototype?screen=home|block&variant=A|B|C   (3 variants per screen, mock data, no persistence).
// Lives on a throwaway branch only; never merged into main.
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

const VARIANTS = ["A", "B", "C"] as const;
type V = (typeof VARIANTS)[number];
type Screen = "home" | "block";

const NAMES: Record<Screen, Record<V, string>> = {
  home: { A: "Ring", B: "Quest feed", C: "One number" },
  block: { A: "Breathe", B: "Cost reframe", C: "Intent first" },
};

// ---- mock data --------------------------------------------------------------
const GOAL_MIN = 180;
const USED_MIN = 142;
const STREAK = 6;
const POINTS = 1240;
const APPS = [
  { name: "Instagram", used: 68, limit: 60, color: "#e1306c" },
  { name: "YouTube", used: 41, limit: 60, color: "#ff3b30" },
  { name: "X", used: 22, limit: 30, color: "#8e8e93" },
  { name: "Reddit", used: 11, limit: 30, color: "#ff6a00" },
];
const WEEK = [210, 188, 164, 201, 150, 175, USED_MIN];
const QUESTS = [
  { t: "Under 2h social", done: false, pts: 50 },
  { t: "One 25-min Focus Session", done: true, pts: 30 },
  { t: "No apps after 22:00", done: false, pts: 40 },
];
const fmt = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;

// ---- small shared bits (fine to share: not layout) ---------------------------
function Ring({ size, pct, color, stroke = 14, children }: { size: number; pct: number; color: string; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#ffffff22" strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c * Math.min(pct, 1)} ${c}`}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {children}
    </View>
  );
}
const Bar = ({ pct, color }: { pct: number; color: string }) => (
  <View style={{ height: 8, borderRadius: 4, backgroundColor: "#ffffff1a", overflow: "hidden" }}>
    <View style={{ width: `${Math.min(pct, 1) * 100}%`, height: 8, backgroundColor: pct > 1 ? "#ff453a" : color }} />
  </View>
);
const T = (p: React.ComponentProps<typeof Text>) => <Text {...p} style={[{ color: "#fff" }, p.style]} />;

// ---- HOME variants -----------------------------------------------------------
function HomeA() {
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120, alignItems: "center" }}>
      <T style={s.muted}>Today</T>
      <View style={{ marginVertical: 20 }}>
        <Ring size={240} pct={USED_MIN / GOAL_MIN} color="#34d399" stroke={18}>
          <T style={{ fontSize: 40, fontWeight: "700" }}>{fmt(USED_MIN)}</T>
          <T style={s.muted}>of {fmt(GOAL_MIN)} goal</T>
        </Ring>
      </View>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 20 }}>
        <T style={s.chip}>🔥 {STREAK}-day streak</T>
        <T style={s.chip}>⭐ {POINTS}</T>
      </View>
      <View style={{ width: "100%", gap: 14 }}>
        {APPS.map((a) => (
          <View key={a.name} style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T>{a.name}</T>
              <T style={s.muted}>{a.used}m / {a.limit}m</T>
            </View>
            <Bar pct={a.used / a.limit} color={a.color} />
          </View>
        ))}
      </View>
      <Pressable style={[s.cta, { marginTop: 28 }]}><T style={s.ctaT}>Start Focus Session · 25 min</T></Pressable>
    </ScrollView>
  );
}

function HomeB() {
  const max = Math.max(...WEEK);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}>
      <View style={[s.card, { flexDirection: "row", justifyContent: "space-between" }]}>
        <View><T style={s.muted}>Streak</T><T style={s.big}>🔥 {STREAK}</T></View>
        <View><T style={s.muted}>Points</T><T style={s.big}>{POINTS}</T></View>
        <View><T style={s.muted}>Badges</T><T style={s.big}>4/10</T></View>
      </View>
      <T style={s.h}>Today's Quests</T>
      {QUESTS.map((q) => (
        <View key={q.t} style={[s.card, { flexDirection: "row", alignItems: "center", gap: 12, opacity: q.done ? 0.55 : 1 }]}>
          <T style={{ fontSize: 22 }}>{q.done ? "✅" : "⭕"}</T>
          <T style={{ flex: 1 }}>{q.t}</T>
          <T style={{ color: "#fbbf24" }}>+{q.pts}</T>
        </View>
      ))}
      <T style={s.h}>Last 7 days</T>
      <View style={[s.card, { flexDirection: "row", alignItems: "flex-end", height: 120, gap: 8 }]}>
        {WEEK.map((m, i) => (
          <View key={i} style={{ flex: 1, height: (m / max) * 90, borderRadius: 6, backgroundColor: i === 6 ? "#34d399" : "#ffffff30" }} />
        ))}
      </View>
      <T style={s.h}>Apps</T>
      {APPS.map((a) => (
        <View key={a.name} style={[s.card, { flexDirection: "row", justifyContent: "space-between" }]}>
          <T>{a.name}</T><T style={{ color: a.used > a.limit ? "#ff453a" : "#9ca3af" }}>{a.used}/{a.limit}m</T>
        </View>
      ))}
      <Pressable style={[s.fab]}><T style={{ fontSize: 22 }}>🎯</T></Pressable>
    </ScrollView>
  );
}

function HomeC() {
  const left = GOAL_MIN - USED_MIN;
  return (
    <View style={{ flex: 1, padding: 28, justifyContent: "space-between", paddingBottom: 110 }}>
      <View style={{ marginTop: 40 }}>
        <T style={s.muted}>{STREAK}-day streak 🔥</T>
        <T style={{ fontSize: 88, fontWeight: "800", marginTop: 10, lineHeight: 92 }}>{fmt(left).replace(" ", "\n")}</T>
        <T style={{ fontSize: 20, color: "#9ca3af" }}>left today before your limit.</T>
        <T style={{ marginTop: 18, color: "#fbbf24" }}>Instagram is already over by 8 minutes.</T>
      </View>
      <View style={{ gap: 12 }}>
        <T style={s.muted}>2 of 3 Quests still open  ·  ⭐ {POINTS}</T>
        <Pressable style={s.cta}><T style={s.ctaT}>Focus now</T></Pressable>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Pressable style={[s.ghost, { flex: 1 }]}><T>Apps</T></Pressable>
          <Pressable style={[s.ghost, { flex: 1 }]}><T>Quests</T></Pressable>
          <Pressable style={[s.ghost, { flex: 1 }]}><T>Stats</T></Pressable>
        </View>
      </View>
    </View>
  );
}

// ---- BLOCK variants ------------------------------------------------------------
function useCountdown(start: number) {
  const [n, setN] = useState(start);
  useEffect(() => {
    if (n <= 0) return;
    const id = setTimeout(() => setN((x) => x - 1), 1000);
    return () => clearTimeout(id);
  }, [n]);
  return [n, () => setN(start)] as const;
}

function BlockA() {
  const [n, reset] = useCountdown(10);
  const [text, setText] = useState("");
  return (
    <View style={{ flex: 1, backgroundColor: "#0b1d2a", alignItems: "center", justifyContent: "center", padding: 28, gap: 22 }}>
      <T style={s.muted}>Instagram is blocked</T>
      <Ring size={190} pct={(10 - n) / 10} color="#60a5fa">
        <T style={{ fontSize: 56, fontWeight: "700" }}>{n > 0 ? n : "✓"}</T>
        <T style={s.muted}>{n > 0 ? "breathe" : "ready"}</T>
      </Ring>
      <TextInput value={text} onChangeText={setText} placeholder="Why are you opening it?" placeholderTextColor="#6b7280" style={s.input} />
      <Pressable style={s.cta} onPress={reset}><T style={s.ctaT}>Go back</T></Pressable>
      <Pressable disabled={n > 0 || text.length < 3} style={[s.link, { opacity: n > 0 || text.length < 3 ? 0.3 : 1 }]}>
        <T style={{ color: "#9ca3af" }}>Continue for 5 minutes</T>
      </Pressable>
    </View>
  );
}

function BlockB() {
  const [held, setHeld] = useState(0);
  const [holding, setHolding] = useState(false);
  useEffect(() => {
    if (!holding) { setHeld(0); return; }
    const id = setInterval(() => setHeld((h) => Math.min(h + 0.05, 1)), 100);
    return () => clearInterval(id);
  }, [holding]);
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, backgroundColor: "#1a0b0b", padding: 24, justifyContent: "center", gap: 18 }}>
      <T style={{ fontSize: 14, color: "#fca5a5" }}>INSTAGRAM · BLOCKED</T>
      <T style={{ fontSize: 34, fontWeight: "800" }}>You're 8 minutes over today.</T>
      <View style={[s.card, { gap: 10 }]}>
        <T>⏱ Today: <T style={{ fontWeight: "700" }}>1h 08m</T> of 1h limit</T>
        <T>🔥 Opening it costs your <T style={{ fontWeight: "700" }}>6-day streak</T></T>
        <T>⭐ Passes today: <T style={{ fontWeight: "700" }}>2 used</T></T>
        <T style={s.muted}>Last 7 days you opened it 31 times.</T>
      </View>
      <Pressable style={s.cta}><T style={s.ctaT}>Go back  (recommended)</T></Pressable>
      <Pressable onPressIn={() => setHolding(true)} onPressOut={() => setHolding(false)} style={[s.ghost, { overflow: "hidden" }]}>
        <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${held * 100}%`, backgroundColor: "#ff453a55" }} />
        <T>{held >= 1 ? "Pass granted · 5 min" : "Hold 5s to open anyway"}</T>
      </Pressable>
    </ScrollView>
  );
}

function BlockC() {
  const reasons = ["Bored", "Message someone", "Look something up", "Habit", "Work"];
  const [pick, setPick] = useState<string | null>(null);
  const [n, reset] = useCountdown(10);
  return (
    <View style={{ flex: 1, backgroundColor: "#12101f", padding: 24, justifyContent: "center", gap: 18 }}>
      <T style={{ fontSize: 28, fontWeight: "800" }}>What for?</T>
      <T style={s.muted}>Pick one to continue. Instagram is blocked.</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {reasons.map((r) => (
          <Pressable key={r} onPress={() => { setPick(r); reset(); }} style={[s.chip, pick === r && { backgroundColor: "#6d5dfc" }]}><T>{r}</T></Pressable>
        ))}
      </View>
      {pick && (
        <View style={[s.card, { gap: 12 }]}>
          <T>"{pick}" — okay. Take {n > 0 ? `${n}s` : "a moment"}, then it's your call.</T>
          <Pressable disabled={n > 0} style={[s.ghost, { opacity: n > 0 ? 0.3 : 1 }]}><T>Open for 5 min</T></Pressable>
        </View>
      )}
      <Pressable style={s.cta}><T style={s.ctaT}>Never mind, go back</T></Pressable>
    </View>
  );
}

const SCREENS: Record<Screen, Record<V, () => React.JSX.Element>> = {
  home: { A: HomeA, B: HomeB, C: HomeC },
  block: { A: BlockA, B: BlockB, C: BlockC },
};

// ---- switcher + route ----------------------------------------------------------
export default function Prototype() {
  const params = useLocalSearchParams<{ screen?: string; variant?: string }>();
  const router = useRouter();
  const screen: Screen = params.screen === "block" ? "block" : "home";
  const variant: V = (VARIANTS as readonly string[]).includes(params.variant ?? "") ? (params.variant as V) : "A";
  const go = (next: Partial<{ screen: Screen; variant: V }>) => router.setParams({ screen, variant, ...next });
  const cycle = (d: number) => go({ variant: VARIANTS[(VARIANTS.indexOf(variant) + d + 3) % 3] });

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") cycle(-1);
      if (e.key === "ArrowRight") cycle(1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const Body = SCREENS[screen][variant];
  const frame = Platform.OS === "web" ? { width: 390, height: 800, borderRadius: 28, overflow: "hidden" as const, borderWidth: 1, borderColor: "#333" } : { flex: 1 };
  return (
    <View style={{ flex: 1, backgroundColor: Platform.OS === "web" ? "#050505" : "#0a0a0f", alignItems: "center", justifyContent: "center" }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[{ backgroundColor: "#0a0a0f" }, frame]}>
        <View style={{ flex: 1, paddingTop: Platform.OS === "web" ? 0 : 36 }}><Body /></View>
        <View style={s.bar}>
          <Pressable onPress={() => go({ screen: screen === "home" ? "block" : "home" })}><T style={s.barT}>{screen.toUpperCase()}</T></Pressable>
          <Pressable onPress={() => cycle(-1)}><T style={s.barT}>◀</T></Pressable>
          <T style={s.barT}>{variant} ({NAMES[screen][variant]})</T>
          <Pressable onPress={() => cycle(1)}><T style={s.barT}>▶</T></Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  muted: { color: "#9ca3af", fontSize: 14 },
  h: { fontSize: 16, fontWeight: "700", marginTop: 6 },
  big: { fontSize: 26, fontWeight: "800" },
  card: { backgroundColor: "#ffffff10", borderRadius: 16, padding: 14 },
  chip: { backgroundColor: "#ffffff18", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, overflow: "hidden" },
  cta: { backgroundColor: "#34d399", borderRadius: 16, paddingVertical: 16, alignItems: "center", width: "100%" },
  ctaT: { color: "#04130d", fontWeight: "800", fontSize: 16 },
  ghost: { borderWidth: 1, borderColor: "#ffffff30", borderRadius: 16, paddingVertical: 14, alignItems: "center", justifyContent: "center" },
  link: { paddingVertical: 8 },
  input: { width: "100%", borderWidth: 1, borderColor: "#ffffff30", borderRadius: 12, padding: 12, color: "#fff" },
  fab: { position: "absolute", right: 8, bottom: 90, width: 56, height: 56, borderRadius: 28, backgroundColor: "#34d399", alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", bottom: 14, alignSelf: "center", flexDirection: "row", gap: 16, alignItems: "center", backgroundColor: "#fff", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 24, shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 8 },
  barT: { color: "#000", fontWeight: "700" },
});

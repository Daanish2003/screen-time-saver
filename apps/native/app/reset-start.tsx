import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { startResetProgram } from "@/lib/db/reset";
import { loadRules, loadSites, type BlockRow } from "@/lib/db/rules";
import { loadHabits } from "@/lib/habit-store";
import { isActive, type Habit } from "@/lib/habits";
import { reporter } from "@/lib/log";
import { RESET_LENGTHS, habitReplacement, type ResetLength } from "@/lib/reset";
import { spacing } from "@/theme";

/** Start a Reset program: length, what to cut (a Group or Blocks from the Blocker), a replacement. */
export default function ResetStart() {
  const router = useRouter();
  const [length, setLength] = useState<ResetLength>(3);
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [pkgs, setPkgs] = useState<string[]>([]);
  const [siteList, setSiteList] = useState<string[]>([]);
  const [cutSites, setCutSites] = useState<string[]>([]);
  const [replacement, setReplacement] = useState("");
  const [overnight, setOvernight] = useState(false);
  const [habits, setHabits] = useState<Habit[]>([]);

  useEffect(() => {
    habitDb()
      .then(loadHabits)
      .then((all) => setHabits(all.filter(isActive)))
      .catch(reporter("reset-start"));
    loadRules()
      .then((r) => {
        setGroups(r.groups);
        setBlocks(r.blocklist);
      })
      .catch(reporter("reset-start"));
    loadSites().then(setSiteList).catch(reporter("reset-start"));
  }, []);

  const togglePkg = (p: string) =>
    setPkgs((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  const toggleSite = (d: string) =>
    setCutSites((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const start = () =>
    startResetProgram({
      length,
      groupId,
      pkgs: groupId ? [] : pkgs,
      sites: groupId ? [] : cutSites,
      replacement,
      schedule: overnight
        ? { days: [1, 2, 3, 4, 5, 6, 7], startMin: 22 * 60, endMin: 6 * 60, mode: "FOCUS" }
        : null,
    })
      .then(() => router.replace("/reset"))
      .catch(reporter("reset-start"));

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Start a Reset" }} />
      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          How long?
        </QText>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {RESET_LENGTHS.map((n) => (
            <QChip
              key={n}
              label={`${n} days`}
              selected={length === n}
              onPress={() => setLength(n)}
            />
          ))}
        </View>
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          What will you cut back?
        </QText>
        {groups.length + blocks.length + siteList.length === 0 ? (
          <QText tone="muted">Add apps or a Group in the Blocker first, or start without.</QText>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {groups.map((g) => (
            <QChip
              key={g.id}
              label={g.name}
              selected={groupId === g.id}
              onPress={() => setGroupId(groupId === g.id ? null : g.id)}
            />
          ))}
          {groupId === null &&
            blocks.map((b) => (
              <QChip
                key={b.pkg}
                label={b.label ?? b.pkg}
                selected={pkgs.includes(b.pkg)}
                onPress={() => togglePkg(b.pkg)}
              />
            ))}
          {groupId === null &&
            siteList.map((d) => (
              <QChip
                key={d}
                testID={`reset-site-${d}`}
                label={d}
                selected={cutSites.includes(d)}
                onPress={() => toggleSite(d)}
              />
            ))}
        </View>
        <QChip
          label="Also block it every night, 22:00 to 06:00"
          selected={overnight}
          onPress={() => setOvernight(!overnight)}
        />
        <QText tone="muted">
          Anything added for the Reset is removed when it ends. Rules you already had stay.
        </QText>
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          When I feel the urge I will...
        </QText>
        {habits.length > 0 ? (
          <>
            <QText tone="muted">Pick a Habit: its Starter version is your replacement.</QText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {habits.map((h) => (
                <QChip
                  key={h.id}
                  label={h.name}
                  selected={replacement === habitReplacement(h)}
                  onPress={() =>
                    setReplacement(replacement === habitReplacement(h) ? "" : habitReplacement(h))
                  }
                />
              ))}
            </View>
          </>
        ) : null}
        <QInput
          placeholder="or write your own, e.g. go for a walk"
          value={replacement}
          onChangeText={setReplacement}
        />
      </QCard>

      <QButton label={`Start ${length} day Reset`} size="lg" onPress={start} />
    </QScreen>
  );
}

import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QChip, QInput, QScreen, QText } from "@/components/ui";
import { startResetProgram } from "@/lib/db/reset";
import { loadRules, type BlockRow } from "@/lib/db/rules";
import { reporter } from "@/lib/log";
import { RESET_LENGTHS, type ResetLength } from "@/lib/reset";
import { spacing } from "@/theme";

/** Start a Reset program: length, what to cut (a Group or Blocks from the Blocker), a replacement. */
export default function ResetStart() {
  const router = useRouter();
  const [length, setLength] = useState<ResetLength>(3);
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [pkgs, setPkgs] = useState<string[]>([]);
  const [replacement, setReplacement] = useState("");

  useEffect(() => {
    loadRules()
      .then((r) => {
        setGroups(r.groups);
        setBlocks(r.blocklist);
      })
      .catch(reporter("reset-start"));
  }, []);

  const togglePkg = (p: string) =>
    setPkgs((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  const start = () =>
    startResetProgram({ length, groupId, pkgs: groupId ? [] : pkgs, replacement })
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
        {groups.length + blocks.length === 0 ? (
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
        </View>
      </QCard>

      <QCard style={{ gap: spacing.md }}>
        <QText variant="title" accessibilityRole="header">
          When I feel the urge I will...
        </QText>
        <QInput
          placeholder="e.g. do my Starter version"
          value={replacement}
          onChangeText={setReplacement}
        />
      </QCard>

      <QButton label={`Start ${length} day Reset`} size="lg" onPress={start} />
    </QScreen>
  );
}

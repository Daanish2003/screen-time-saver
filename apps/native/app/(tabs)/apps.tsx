import { useFocusEffect } from "expo-router";
import { Button, Card, Chip } from "heroui-native";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { Container } from "@/components/container";
import { addPresetGroup, deleteGroup, loadRules, setBlocked, type BlockRow } from "@/lib/db/rules";
import { todayUsage } from "@/lib/db/usage";
import { GROUP_PRESETS, presetMembers, type Group } from "@/lib/groups";
import { loadInstalledApps, type InstalledApp } from "@/lib/installed-apps";
import { formatMinutes, minutes } from "@/lib/usage";

export default function Apps() {
  const [blocklist, setBlocklist] = useState<BlockRow[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [picking, setPicking] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false); // collapsed by default
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const refresh = useCallback(async () => {
    const r = await loadRules();
    setBlocklist(r.blocklist);
    setGroups(r.groups);
    setUsage(Object.fromEntries((await todayUsage()).map((u) => [u.pkg, u.ms])));
  }, []);

  useFocusEffect(
    useCallback(() => {
      try {
        setInstalled(loadInstalledApps());
      } catch {
        // picker stays empty
      }
      refresh().catch(() => {});
    }, [refresh]),
  );

  const labels = useMemo(() => Object.fromEntries(installed.map((a) => [a.pkg, a.label])), [installed]);
  const nameOf = (b: BlockRow) => b.label ?? labels[b.pkg] ?? b.pkg;
  const blocked = useMemo(() => new Set(blocklist.map((b) => b.pkg)), [blocklist]);
  const shown = installed.filter((a) => a.label.toLowerCase().includes(query.toLowerCase()));

  const toggle = async (a: InstalledApp) => {
    await setBlocked(a.pkg, a.label, !blocked.has(a.pkg));
    await refresh();
  };

  const row = (b: BlockRow) => (
    <View key={b.pkg} className="flex-row items-center justify-between py-1">
      <Text className="text-foreground flex-1" numberOfLines={1}>
        {nameOf(b)}
      </Text>
      <Text className="text-muted mr-3">{formatMinutes(minutes(usage[b.pkg] ?? 0))} today</Text>
      <Pressable
        testID={`unblock-${b.pkg}`}
        onPress={async () => {
          await setBlocked(b.pkg, null, false);
          await refresh();
        }}
      >
        <Text className="text-danger">Remove</Text>
      </Pressable>
    </View>
  );

  return (
    <Container className="p-6">
      <View className="flex-row items-center justify-between mb-4">
        <Text className="text-3xl font-bold text-foreground">Apps</Text>
        <Button testID="add-apps" size="sm" onPress={() => setPicking((p) => !p)}>
          <Button.Label>{picking ? "Done" : "+ Add app"}</Button.Label>
        </Button>
      </View>

      {picking && (
        <Card variant="secondary" className="p-4 mb-4 gap-2">
          <Card.Title>Installed apps</Card.Title>
          <TextInput
            testID="app-search"
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            className="text-foreground border border-border rounded-lg px-3 py-2"
          />
          {shown.map((a) => (
            <Pressable
              key={a.pkg}
              testID={`pick-${a.pkg}`}
              onPress={() => toggle(a)}
              className="flex-row items-center justify-between py-2"
            >
              <Text className="text-foreground flex-1" numberOfLines={1}>
                {a.label}
              </Text>
              <Chip variant={blocked.has(a.pkg) ? "primary" : "secondary"}>
                <Chip.Label>{blocked.has(a.pkg) ? "Blocked" : "Block"}</Chip.Label>
              </Chip>
            </Pressable>
          ))}
        </Card>
      )}

      <Card variant="secondary" className="p-4 gap-1 mb-4">
        <Card.Title>Blocklist ({blocklist.length})</Card.Title>
        {blocklist.length === 0 ? (
          <Text className="text-muted">Nothing blocked yet. Tap "+ Add app" or start a Group.</Text>
        ) : (
          blocklist.map(row)
        )}
      </Card>

      <Card variant="secondary" className="p-4 gap-2">
        <Pressable
          testID="groups-header"
          onPress={() => setGroupsOpen((o) => !o)}
          className="flex-row justify-between"
        >
          <Card.Title>Groups ({groups.length})</Card.Title>
          <Text className="text-muted">{groupsOpen ? "Hide" : "Show"}</Text>
        </Pressable>
        {groupsOpen && (
          <View className="gap-3">
            {groups.map((g) => {
              const members = blocklist.filter((b) => b.groupId === g.id);
              const total = minutes(members.reduce((s, b) => s + (usage[b.pkg] ?? 0), 0));
              return (
                <View key={g.id} className="gap-1">
                  <Pressable
                    testID={`group-${g.name}`}
                    onPress={() => setOpenGroup(openGroup === g.id ? null : g.id)}
                    className="flex-row justify-between"
                  >
                    <Text className="text-foreground font-semibold">
                      {g.name} · {members.length}
                    </Text>
                    <Text className="text-muted">{formatMinutes(total)} today</Text>
                  </Pressable>
                  {openGroup === g.id && (
                    <View className="pl-3">
                      {members.map(row)}
                      <Pressable
                        testID={`delete-group-${g.name}`}
                        onPress={async () => {
                          await deleteGroup(g.id);
                          await refresh();
                        }}
                      >
                        <Text className="text-danger py-1">Delete Group</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })}
            <Text className="text-muted">Start from a preset</Text>
            <View className="flex-row flex-wrap gap-2">
              {GROUP_PRESETS.map((p) => {
                const members = presetMembers(p, installed.map((a) => a.pkg));
                return (
                  <Pressable
                    key={p.name}
                    testID={`preset-${p.name}`}
                    disabled={members.length === 0 || groups.some((g) => g.name === p.name)}
                    onPress={async () => {
                      await addPresetGroup(p.name, members, labels);
                      await refresh();
                    }}
                    style={{ opacity: members.length === 0 || groups.some((g) => g.name === p.name) ? 0.4 : 1 }}
                  >
                    <Chip variant="secondary">
                      <Chip.Label>
                        {p.name} ({members.length})
                      </Chip.Label>
                    </Chip>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </Card>
    </Container>
  );
}

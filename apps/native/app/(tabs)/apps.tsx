import { useFocusEffect, useRouter } from "expo-router";
import { Button, Card, Chip } from "heroui-native";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { Container } from "@/components/container";
import {
  addLimit,
  addPresetGroup,
  deleteGroup,
  deleteLimit,
  loadLimits,
  loadRules,
  setBlocked,
  type BlockRow,
} from "@/lib/db/rules";
import { todayUsage } from "@/lib/db/usage";
import { GROUP_PRESETS, presetMembers, type Group } from "@/lib/groups";
import { describeLimit, type LimitRow } from "@/lib/limits";
import { addOwnerExempt, loadExemptMap, loadOwnerExempt, removeOwnerExempt } from "@/lib/db/exempt";
import { pickerEntries, type ExemptReason } from "@/lib/exempt";
import { loadInstalledApps, type InstalledApp } from "@/lib/installed-apps";
import { formatMinutes, minutes } from "@/lib/usage";
import { reporter } from "@/lib/log";

export default function Apps() {
  const router = useRouter();
  const [blocklist, setBlocklist] = useState<BlockRow[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [installed, setInstalled] = useState<InstalledApp[]>([]);
  const [picking, setPicking] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false); // collapsed by default
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [exempt, setExempt] = useState<Map<string, ExemptReason>>(new Map());
  const [ownerExempt, setOwnerExempt] = useState<string[]>([]);
  const [exemptInput, setExemptInput] = useState("");
  const [exemptError, setExemptError] = useState<string | null>(null);
  const [limits, setLimits] = useState<LimitRow[]>([]);
  const [limitForm, setLimitForm] = useState(false);
  const [lKind, setLKind] = useState<"minutes" | "opens">("minutes");
  const [lValue, setLValue] = useState("");
  const [lPerOpen, setLPerOpen] = useState("");
  const [lQuery, setLQuery] = useState("");
  const [lError, setLError] = useState<string | null>(null);
  const [lTarget, setLTarget] = useState<{ pkg: string | null; groupId: string | null } | null>(
    null,
  );

  const refresh = useCallback(async () => {
    const r = await loadRules();
    setBlocklist(r.blocklist);
    setGroups(r.groups);
    setLimits(await loadLimits());
    setExempt(await loadExemptMap());
    setOwnerExempt(await loadOwnerExempt());
    setUsage(Object.fromEntries((await todayUsage()).map((u) => [u.pkg, u.ms])));
  }, []);

  useFocusEffect(
    useCallback(() => {
      try {
        setInstalled(loadInstalledApps());
      } catch {
        // picker stays empty
      }
      refresh().catch(reporter("apps"));
    }, [refresh]),
  );

  const labels = useMemo(
    () => Object.fromEntries(installed.map((a) => [a.pkg, a.label])),
    [installed],
  );
  const nameOf = (b: BlockRow) => b.label ?? labels[b.pkg] ?? b.pkg;
  const blocked = useMemo(() => new Set(blocklist.map((b) => b.pkg)), [blocklist]);
  const shown = pickerEntries(
    installed.filter((a) => a.label.toLowerCase().includes(query.toLowerCase())),
    blocked,
    exempt,
  );

  const toggle = async (a: InstalledApp) => {
    if (exempt.has(a.pkg)) return; // exempt apps cannot be blocked
    await setBlocked(a.pkg, a.label, !blocked.has(a.pkg));
    await refresh();
  };

  const targetName = (l: { pkg: string | null; groupId: string | null }) =>
    l.groupId
      ? `Group: ${groups.find((g) => g.id === l.groupId)?.name ?? "?"}`
      : (labels[l.pkg ?? ""] ?? blocklist.find((b) => b.pkg === l.pkg)?.label ?? l.pkg ?? "?");
  const valueNum = Number.parseInt(lValue, 10);
  const perOpenNum = Number.parseInt(lPerOpen, 10);
  const canSave = !!lTarget && valueNum > 0;
  const saveLimit = async () => {
    if (!lTarget || !(valueNum > 0)) return;
    try {
      await addLimit({
        kind: lKind,
        value: valueNum,
        perOpen: lKind === "opens" && perOpenNum > 0 ? perOpenNum : null,
        ...lTarget,
      });
    } catch (e) {
      setLError(String(e));
      return;
    }
    setLError(null);
    setLimitForm(false);
    setLValue("");
    setLPerOpen("");
    setLTarget(null);
    setLQuery("");
    await refresh();
  };
  const targetMatches = installed
    .filter((a) => lQuery.length > 0 && a.label.toLowerCase().includes(lQuery.toLowerCase()))
    .slice(0, 5);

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
              disabled={a.disabled}
              accessibilityState={{ disabled: a.disabled }}
              onPress={() => toggle(a)}
              className={`flex-row items-center justify-between py-2 ${a.disabled ? "opacity-60" : ""}`}
            >
              <View className="flex-1">
                <Text className="text-foreground" numberOfLines={1}>
                  {a.label}
                </Text>
                {a.reason && (
                  <Text testID={`exempt-reason-${a.pkg}`} className="text-muted text-xs">
                    {a.reason}
                  </Text>
                )}
              </View>
              <View pointerEvents="none">
                <Chip variant={a.blocked ? "primary" : "secondary"}>
                  <Chip.Label>
                    {a.disabled ? "Never blocked" : a.blocked ? "Blocked" : "Block"}
                  </Chip.Label>
                </Chip>
              </View>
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

      <Card variant="secondary" className="p-4 gap-2 mb-4">
        <Card.Title>Never blocked ({ownerExempt.length} added by you)</Card.Title>
        <Text className="text-muted">
          Payment, banking, wallet, phone and SMS apps are never blocked and never count toward
          Limits. Add any other app by its package name.
        </Text>
        {ownerExempt.map((p) => (
          <View key={p} className="flex-row items-center justify-between py-1">
            <Text className="text-foreground flex-1" numberOfLines={1}>
              {labels[p] ?? p}
            </Text>
            <Pressable
              testID={`remove-exempt-${p}`}
              onPress={async () => {
                await removeOwnerExempt(p);
                await refresh();
              }}
            >
              <Text className="text-danger">Remove</Text>
            </Pressable>
          </View>
        ))}
        <TextInput
          testID="exempt-input"
          value={exemptInput}
          onChangeText={setExemptInput}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="com.example.bank"
          className="text-foreground border border-border rounded-lg px-3 py-2"
        />
        {exemptError && <Text className="text-danger">{exemptError}</Text>}
        <Button
          testID="add-exempt"
          size="sm"
          onPress={async () => {
            const ok = await addOwnerExempt(exemptInput);
            setExemptError(ok ? null : "That is not a package name, such as com.example.bank.");
            if (ok) setExemptInput("");
            await refresh();
          }}
        >
          <Button.Label>Never block this app</Button.Label>
        </Button>
      </Card>

      <Pressable
        testID="link-schedules"
        onPress={() => router.push("/schedules")}
        className="flex-row justify-between py-2 mb-2"
      >
        <Text className="text-foreground font-semibold">Schedules and Pause</Text>
        <Text className="text-muted">›</Text>
      </Pressable>

      <Card variant="secondary" className="p-4 gap-2 mb-4">
        <View className="flex-row items-center justify-between">
          <Card.Title>Limits ({limits.length})</Card.Title>
          <Pressable testID="add-limit" onPress={() => setLimitForm((f) => !f)}>
            <Text className="text-accent">{limitForm ? "Cancel" : "+ Add limit"}</Text>
          </Pressable>
        </View>
        {limits.length === 0 && !limitForm && (
          <Text className="text-muted">
            No Limits. Cap an app or Group by minutes a day, or by opens a day.
          </Text>
        )}
        {limits.map((l) => (
          <View key={l.id} className="flex-row items-center justify-between py-1">
            <Text className="text-foreground flex-1" numberOfLines={1}>
              {targetName(l)}
            </Text>
            <Text className="text-muted mr-3">{describeLimit(l)}</Text>
            <Pressable
              testID={`delete-limit-${l.pkg ?? l.groupId}`}
              onPress={async () => {
                await deleteLimit(l.id);
                await refresh();
              }}
            >
              <Text className="text-danger">Remove</Text>
            </Pressable>
          </View>
        ))}
        {limitForm && (
          <View className="gap-2">
            <View className="flex-row gap-2">
              {(["minutes", "opens"] as const).map((k) => (
                <Pressable key={k} testID={`limit-kind-${k}`} onPress={() => setLKind(k)}>
                  <View pointerEvents="none">
                    <Chip variant={lKind === k ? "primary" : "secondary"}>
                      <Chip.Label>{k === "minutes" ? "Minutes a day" : "Opens a day"}</Chip.Label>
                    </Chip>
                  </View>
                </Pressable>
              ))}
            </View>
            <TextInput
              testID="limit-value"
              value={lValue}
              onChangeText={setLValue}
              keyboardType="number-pad"
              placeholder={lKind === "minutes" ? "Minutes per day" : "Opens per day"}
              className="text-foreground border border-border rounded-lg px-3 py-2"
            />
            {lKind === "opens" && (
              <TextInput
                testID="limit-per-open"
                value={lPerOpen}
                onChangeText={setLPerOpen}
                keyboardType="number-pad"
                placeholder="Minutes per open (optional)"
                className="text-foreground border border-border rounded-lg px-3 py-2"
              />
            )}
            <Text className="text-muted">
              For {lTarget ? targetName(lTarget) : "(pick a Group or search an app)"}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {groups.map((g) => (
                <Pressable
                  key={g.id}
                  testID={`limit-target-group-${g.name}`}
                  onPress={() => setLTarget({ pkg: null, groupId: g.id })}
                >
                  <View pointerEvents="none">
                    <Chip variant={lTarget?.groupId === g.id ? "primary" : "secondary"}>
                      <Chip.Label>{g.name}</Chip.Label>
                    </Chip>
                  </View>
                </Pressable>
              ))}
            </View>
            <TextInput
              testID="limit-app-search"
              value={lQuery}
              onChangeText={setLQuery}
              placeholder="Search an app"
              className="text-foreground border border-border rounded-lg px-3 py-2"
            />
            {targetMatches.map((a) => (
              <Pressable
                key={a.pkg}
                testID={`limit-target-${a.pkg}`}
                onPress={() => setLTarget({ pkg: a.pkg, groupId: null })}
                className="py-1"
              >
                <Text className="text-foreground">{a.label}</Text>
              </Pressable>
            ))}
            <Button testID="save-limit" size="sm" isDisabled={!canSave} onPress={saveLimit}>
              <Button.Label>Save limit</Button.Label>
            </Button>
            {lError && <Text className="text-danger">{lError}</Text>}
          </View>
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
                const members = presetMembers(
                  p,
                  installed.map((a) => a.pkg),
                );
                return (
                  <Pressable
                    key={p.name}
                    testID={`preset-${p.name}`}
                    disabled={members.length === 0 || groups.some((g) => g.name === p.name)}
                    onPress={async () => {
                      await addPresetGroup(p.name, members, labels);
                      await refresh();
                    }}
                    style={{
                      opacity:
                        members.length === 0 || groups.some((g) => g.name === p.name) ? 0.4 : 1,
                    }}
                  >
                    <View pointerEvents="none">
                      <Chip variant="secondary">
                        <Chip.Label>
                          {p.name} ({members.length})
                        </Chip.Label>
                      </Chip>
                    </View>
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

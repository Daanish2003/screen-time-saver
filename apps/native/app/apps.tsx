import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import {
  QButton,
  QCard,
  QChip,
  QInput,
  QLoading,
  QScreen,
  QSkeletonCard,
  QText,
} from "@/components/ui";
import {
  addLimit,
  addPresetGroup,
  addSite,
  removeSite,
  deleteGroup,
  deleteLimit,
  setBlocked,
  setSiteGroup,
  type BlockRow,
} from "@/lib/db/rules";
import { GROUP_PRESETS, presetMembers } from "@/lib/groups";
import { shouldAskPermissions } from "@/lib/first-run";
import Blocker from "../modules/blocker";
import { describeLimit } from "@/lib/limits";
import { setBlockGate } from "@/lib/db/habit-gates";
import { addOwnerExempt, removeOwnerExempt } from "@/lib/db/exempt";
import { pickerEntries } from "@/lib/exempt";
import type { InstalledApp } from "@/lib/installed-apps";
import { formatMinutes, minutes } from "@/lib/usage";
import { useAppsData } from "@/lib/use-apps-data";
import { spacing } from "@/theme";

export default function Apps() {
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false); // collapsed by default
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [exemptInput, setExemptInput] = useState("");
  const [exemptError, setExemptError] = useState<string | null>(null);
  const [siteInput, setSiteInput] = useState("");
  const [siteError, setSiteError] = useState<string | null>(null);
  const [gateFor, setGateFor] = useState<string | null>(null);
  const [groupFor, setGroupFor] = useState<string | null>(null);
  const [limitForm, setLimitForm] = useState(false);
  const [lKind, setLKind] = useState<"minutes" | "opens">("minutes");
  const [lValue, setLValue] = useState("");
  const [lPerOpen, setLPerOpen] = useState("");
  const [lQuery, setLQuery] = useState("");
  const [lError, setLError] = useState<string | null>(null);
  const [lTarget, setLTarget] = useState<{
    pkg: string | null;
    groupId: string | null;
  } | null>(null);

  const {
    loaded,
    blocklist,
    groups,
    sites,
    siteBlocks,
    usage,
    installed,
    exempt,
    ownerExempt,
    limits,
    habits,
    gates,
    labels,
    blocked,
    refresh,
  } = useAppsData();
  const nameOf = (b: BlockRow) => b.label ?? labels[b.pkg] ?? b.pkg;
  const shown = pickerEntries(
    installed.filter((a) => a.label.toLowerCase().includes(query.toLowerCase())),
    blocked,
    exempt,
  );

  const toggle = async (a: InstalledApp) => {
    const wasEmpty = blocked.size === 0;
    const nowBlocked = !blocked.has(a.pkg);
    await setBlocked(a.pkg, a.label, nowBlocked);
    await refresh();
    // The first Block is when permissions start to matter: ask for them now, with the reason.
    const granted = {
      usage: await Blocker.isUsageAccessGranted(),
      overlay: await Blocker.isOverlayGranted(),
    };
    if (shouldAskPermissions(wasEmpty, nowBlocked, granted)) router.push("/onboarding");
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

  const siteGroupOf = (domain: string) =>
    siteBlocks.find((s) => s.domain === domain)?.groupId ?? null;
  const gateName = (pkg: string) => habits.find((h) => h.id === gates[pkg])?.name ?? null;
  const setGate = async (pkg: string, habitId: string | null) => {
    await setBlockGate(pkg, habitId);
    setGateFor(null);
    await refresh();
  };
  const row = (b: BlockRow) => (
    <View key={b.pkg}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          minHeight: 48,
        }}
      >
        <View style={{ flex: 1 }}>
          <QText numberOfLines={1}>{nameOf(b)}</QText>
          {gateName(b.pkg) && (
            <QText testID={`gate-label-${b.pkg}`} tone="muted" numberOfLines={1}>
              Locked until: {gateName(b.pkg)}
            </QText>
          )}
        </View>
        <QText tone="muted">{formatMinutes(minutes(usage[b.pkg] ?? 0))} today</QText>
        <Pressable
          testID={`gate-${b.pkg}`}
          accessibilityRole="button"
          accessibilityLabel={`Habit gate for ${nameOf(b)}`}
          hitSlop={8}
          style={{ minHeight: 48, justifyContent: "center" }}
          onPress={() => setGateFor(gateFor === b.pkg ? null : b.pkg)}
        >
          <QText tone="primary">{gateName(b.pkg) ? "Gate" : "Lock"}</QText>
        </Pressable>
        <Pressable
          testID={`unblock-${b.pkg}`}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${nameOf(b)} from Blocklist`}
          hitSlop={8}
          style={{ minHeight: 48, justifyContent: "center" }}
          onPress={async () => {
            await setBlocked(b.pkg, null, false);
            await refresh();
          }}
        >
          <QText tone="danger">Remove</QText>
        </Pressable>
      </View>
      {gateFor === b.pkg && (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
          <QText tone="muted">
            {habits.length === 0
              ? "Add a Habit on Today first. Then you can lock this app until it is done."
              : "Locked until this Habit is done today. Payment mode and never-blocked apps still open it."}
          </QText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <QChip
              testID={`gate-none-${b.pkg}`}
              label="No gate"
              selected={!gates[b.pkg]}
              onPress={() => setGate(b.pkg, null)}
            />
            {habits.map((h) => (
              <QChip
                key={h.id}
                testID={`gate-habit-${b.pkg}-${h.id}`}
                label={h.name}
                selected={gates[b.pkg] === h.id}
                onPress={() => setGate(b.pkg, h.id)}
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
  const wrap = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  } as const;

  if (!loaded) {
    return (
      <QScreen pushed>
        <QLoading label="Loading your apps" />
        <QSkeletonCard lines={3} />
        <QSkeletonCard />
      </QScreen>
    );
  }

  return (
    <QScreen
      pushed
      headerRight={
        <QButton
          testID="add-apps"
          label={picking ? "Done" : "+ Add app"}
          accessibilityLabel={picking ? "Done adding apps" : "Add app to Blocklist"}
          onPress={() => setPicking((p) => !p)}
        />
      }
    >
      {picking && (
        <QCard style={{ gap: spacing.sm }}>
          <QText variant="title" accessibilityRole="header">
            Installed apps
          </QText>
          <QInput testID="app-search" value={query} onChangeText={setQuery} placeholder="Search" />
          {shown.map((a) => (
            <Pressable
              key={a.pkg}
              testID={`pick-${a.pkg}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: a.disabled }}
              accessibilityLabel={
                a.reason
                  ? `${a.label}, never blocked. ${a.reason}`
                  : `${a.label}, ${a.blocked ? "blocked, tap to unblock" : "tap to block"}`
              }
              disabled={a.disabled}
              onPress={() => toggle(a)}
              style={{
                opacity: a.disabled ? 0.6 : 1,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing.md,
                minHeight: 48,
              }}
            >
              <View style={{ flex: 1 }}>
                <QText numberOfLines={1}>{a.label}</QText>
                {a.reason && (
                  <QText testID={`exempt-reason-${a.pkg}`} tone="muted">
                    {a.reason}
                  </QText>
                )}
              </View>
              <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
                <QChip
                  label={a.disabled ? "Never blocked" : a.blocked ? "Blocked" : "Block"}
                  selected={a.blocked}
                />
              </View>
            </Pressable>
          ))}
        </QCard>
      )}

      <QCard style={{ gap: spacing.xs }}>
        <QText variant="title" accessibilityRole="header">
          Blocklist ({blocklist.length})
        </QText>
        {blocklist.length === 0 ? (
          <QText tone="muted">Nothing blocked yet. Tap "+ Add app" or start a Group.</QText>
        ) : (
          blocklist.map(row)
        )}
      </QCard>

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Sites ({sites.length})
        </QText>
        <QText tone="muted">
          A Site is a whole domain: reddit.com also covers old.reddit.com. Type or paste a domain.
          Sites cannot have Limits.
        </QText>
        {sites.map((d) => (
          <View key={d}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                minHeight: 48,
              }}
            >
              <View style={{ flex: 1 }}>
                <QText numberOfLines={1}>{d}</QText>
                {gateName(d) && (
                  <QText testID={`gate-label-${d}`} tone="muted" numberOfLines={1}>
                    Locked until: {gateName(d)}
                  </QText>
                )}
              </View>
              <Pressable
                testID={`gate-${d}`}
                accessibilityRole="button"
                accessibilityLabel={`Habit gate for ${d}`}
                hitSlop={8}
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() => setGateFor(gateFor === d ? null : d)}
              >
                <QText tone="primary">{gateName(d) ? "Gate" : "Lock"}</QText>
              </Pressable>
              <Pressable
                testID={`site-group-${d}`}
                accessibilityRole="button"
                accessibilityLabel={`Group for ${d}`}
                hitSlop={8}
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() => setGroupFor(groupFor === d ? null : d)}
              >
                <QText tone="primary">
                  {groups.find((g) => g.id === siteGroupOf(d))?.name ?? "Group"}
                </QText>
              </Pressable>
              <Pressable
                testID={`remove-site-${d}`}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${d} from Sites`}
                hitSlop={8}
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={async () => {
                  await removeSite(d);
                  await refresh();
                }}
              >
                <QText tone="danger">Remove</QText>
              </Pressable>
            </View>
            {groupFor === d && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: spacing.sm,
                  paddingBottom: spacing.sm,
                }}
              >
                <QChip
                  testID={`site-group-none-${d}`}
                  label="No Group"
                  selected={!siteGroupOf(d)}
                  onPress={async () => {
                    await setSiteGroup(d, null);
                    await refresh();
                  }}
                />
                {groups.map((g) => (
                  <QChip
                    key={g.id}
                    testID={`site-group-${d}-${g.name}`}
                    label={g.name}
                    selected={siteGroupOf(d) === g.id}
                    onPress={async () => {
                      await setSiteGroup(d, g.id);
                      await refresh();
                    }}
                  />
                ))}
              </View>
            )}
            {gateFor === d && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: spacing.sm,
                  paddingBottom: spacing.sm,
                }}
              >
                <QChip
                  testID={`gate-none-${d}`}
                  label="No gate"
                  selected={!gates[d]}
                  onPress={() => setGate(d, null)}
                />
                {habits.map((h) => (
                  <QChip
                    key={h.id}
                    testID={`gate-habit-${d}-${h.id}`}
                    label={h.name}
                    selected={gates[d] === h.id}
                    onPress={() => setGate(d, h.id)}
                  />
                ))}
              </View>
            )}
          </View>
        ))}
        <QInput
          testID="site-input"
          value={siteInput}
          onChangeText={setSiteInput}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="reddit.com"
        />
        {siteError && <QText tone="danger">{siteError}</QText>}
        <QButton
          testID="add-site"
          label="Add Site"
          onPress={async () => {
            const ok = await addSite(siteInput);
            setSiteError(ok ? null : "That is not a domain, such as reddit.com.");
            if (ok) setSiteInput("");
            await refresh();
          }}
        />
      </QCard>

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Never blocked ({ownerExempt.length} added by you)
        </QText>
        <QText tone="muted">
          Payment, banking, wallet, phone and SMS apps are never blocked and never count toward
          Limits. Add any other app by its package name.
        </QText>
        {ownerExempt.map((p) => (
          <View
            key={p}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              minHeight: 48,
            }}
          >
            <QText style={{ flex: 1 }} numberOfLines={1}>
              {labels[p] ?? p}
            </QText>
            <Pressable
              testID={`remove-exempt-${p}`}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${labels[p] ?? p} from never blocked`}
              hitSlop={8}
              style={{ minHeight: 48, justifyContent: "center" }}
              onPress={async () => {
                await removeOwnerExempt(p);
                await refresh();
              }}
            >
              <QText tone="danger">Remove</QText>
            </Pressable>
          </View>
        ))}
        <QInput
          testID="exempt-input"
          value={exemptInput}
          onChangeText={setExemptInput}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="com.example.bank"
        />
        {exemptError && <QText tone="danger">{exemptError}</QText>}
        <QButton
          testID="add-exempt"
          label="Never block this app"
          onPress={async () => {
            const ok = await addOwnerExempt(exemptInput);
            setExemptError(ok ? null : "That is not a package name, such as com.example.bank.");
            if (ok) setExemptInput("");
            await refresh();
          }}
        />
      </QCard>

      <QCard style={{ gap: spacing.sm }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <QText variant="title" accessibilityRole="header">
            Limits ({limits.length})
          </QText>
          <Pressable
            testID="add-limit"
            accessibilityRole="button"
            style={{ minHeight: 48, justifyContent: "center" }}
            onPress={() => setLimitForm((f) => !f)}
          >
            <QText tone="primary">{limitForm ? "Cancel" : "+ Add limit"}</QText>
          </Pressable>
        </View>
        {limits.length === 0 && !limitForm && (
          <QText tone="muted">
            No Limits. Cap an app or Group by minutes a day, or by opens a day.
          </QText>
        )}
        {limits.map((l) => (
          <View
            key={l.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              minHeight: 48,
            }}
          >
            <QText style={{ flex: 1 }} numberOfLines={1}>
              {targetName(l)}
            </QText>
            <QText tone="muted">{describeLimit(l)}</QText>
            <Pressable
              testID={`delete-limit-${l.pkg ?? l.groupId}`}
              accessibilityRole="button"
              accessibilityLabel={`Remove Limit for ${targetName(l)}`}
              hitSlop={8}
              style={{ minHeight: 48, justifyContent: "center" }}
              onPress={async () => {
                await deleteLimit(l.id);
                await refresh();
              }}
            >
              <QText tone="danger">Remove</QText>
            </Pressable>
          </View>
        ))}
        {limitForm && (
          <View style={{ gap: spacing.sm }}>
            <View style={wrap}>
              {(["minutes", "opens"] as const).map((k) => (
                <QChip
                  key={k}
                  testID={`limit-kind-${k}`}
                  label={k === "minutes" ? "Minutes a day" : "Opens a day"}
                  selected={lKind === k}
                  onPress={() => setLKind(k)}
                />
              ))}
            </View>
            <QInput
              testID="limit-value"
              value={lValue}
              onChangeText={setLValue}
              keyboardType="number-pad"
              placeholder={lKind === "minutes" ? "Minutes per day" : "Opens per day"}
            />
            {lKind === "opens" && (
              <QInput
                testID="limit-per-open"
                value={lPerOpen}
                onChangeText={setLPerOpen}
                keyboardType="number-pad"
                placeholder="Minutes per open (optional)"
              />
            )}
            <QText tone="muted">
              For {lTarget ? targetName(lTarget) : "(pick a Group or search an app)"}
            </QText>
            <View style={wrap}>
              {groups.map((g) => (
                <QChip
                  key={g.id}
                  testID={`limit-target-group-${g.name}`}
                  label={g.name}
                  selected={lTarget?.groupId === g.id}
                  onPress={() => setLTarget({ pkg: null, groupId: g.id })}
                />
              ))}
            </View>
            <QInput
              testID="limit-app-search"
              value={lQuery}
              onChangeText={setLQuery}
              placeholder="Search an app"
            />
            {targetMatches.map((a) => (
              <Pressable
                key={a.pkg}
                testID={`limit-target-${a.pkg}`}
                accessibilityRole="button"
                accessibilityLabel={`Target ${a.label}`}
                onPress={() => setLTarget({ pkg: a.pkg, groupId: null })}
                style={{ minHeight: 48, justifyContent: "center" }}
              >
                <QText>{a.label}</QText>
              </Pressable>
            ))}
            <QButton
              testID="save-limit"
              label="Save limit"
              disabled={!canSave}
              onPress={saveLimit}
            />
            {lError && <QText tone="danger">{lError}</QText>}
          </View>
        )}
      </QCard>

      <QCard style={{ gap: spacing.sm }}>
        <Pressable
          testID="groups-header"
          accessibilityRole="button"
          accessibilityLabel={`Groups, ${groups.length}, ${groupsOpen ? "tap to hide" : "tap to show"}`}
          onPress={() => setGroupsOpen((o) => !o)}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            minHeight: 48,
          }}
        >
          <QText variant="title">Groups ({groups.length})</QText>
          <QText tone="muted">{groupsOpen ? "Hide" : "Show"}</QText>
        </Pressable>
        {groupsOpen && (
          <View style={{ gap: spacing.md }}>
            {groups.map((g) => {
              const members = blocklist.filter((b) => b.groupId === g.id);
              // Sites in a Group are counted, never timed (SPEC-v5).
              const groupSites = siteBlocks.filter((s) => s.groupId === g.id);
              const counts = `${members.length} ${members.length === 1 ? "app" : "apps"}${
                groupSites.length > 0
                  ? `, ${groupSites.length} ${groupSites.length === 1 ? "Site" : "Sites"}`
                  : ""
              }`;
              const total = minutes(members.reduce((s, b) => s + (usage[b.pkg] ?? 0), 0));
              return (
                <View key={g.id} style={{ gap: spacing.xs }}>
                  <Pressable
                    testID={`group-${g.name}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${g.name}, ${counts}, ${formatMinutes(total)} app time today`}
                    onPress={() => setOpenGroup(openGroup === g.id ? null : g.id)}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      minHeight: 48,
                      alignItems: "center",
                    }}
                  >
                    <QText variant="label">
                      {g.name} · {members.length + groupSites.length}
                    </QText>
                    <QText tone="muted">{formatMinutes(total)} today</QText>
                  </Pressable>
                  {openGroup === g.id && (
                    <View style={{ paddingLeft: spacing.md }}>
                      {members.map(row)}
                      {groupSites.map((s) => (
                        <View key={s.domain} style={{ minHeight: 48, justifyContent: "center" }}>
                          <QText numberOfLines={1}>{s.domain}</QText>
                        </View>
                      ))}
                      <Pressable
                        testID={`delete-group-${g.name}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete Group ${g.name}`}
                        style={{ minHeight: 48, justifyContent: "center" }}
                        onPress={async () => {
                          await deleteGroup(g.id);
                          await refresh();
                        }}
                      >
                        <QText tone="danger">Delete Group</QText>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })}
            <QText tone="muted">Start from a preset</QText>
            <View style={wrap}>
              {GROUP_PRESETS.map((p) => {
                const members = presetMembers(
                  p,
                  installed.map((a) => a.pkg),
                );
                return (
                  <QChip
                    key={p.name}
                    testID={`preset-${p.name}`}
                    label={`${p.name} (${members.length + p.sites.length})`}
                    disabled={
                      members.length + p.sites.length === 0 || groups.some((g) => g.name === p.name)
                    }
                    onPress={async () => {
                      await addPresetGroup(p.name, members, labels, p.sites);
                      await refresh();
                    }}
                  />
                );
              })}
            </View>
          </View>
        )}
      </QCard>
    </QScreen>
  );
}

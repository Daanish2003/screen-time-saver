import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QInput, QText } from "@/components/ui";
import { archiveReward, loadRewards, redeem, saveReward } from "@/lib/db/rewards";
import { reporter } from "@/lib/log";
import { activeRewards, type Reward } from "@/lib/rewards";
import { spacing } from "@/theme";

/** Rewards on the You tab: create, edit, archive and redeem. `points` is the current balance. */
export function RewardsCard({ points, onSpent }: { points: number; onSpent: () => void }) {
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [editing, setEditing] = useState<string | null>(null); // reward id, or "new"
  const [name, setName] = useState("");
  const [cost, setCost] = useState("");
  const [message, setMessage] = useState("");

  const reload = useCallback(() => {
    loadRewards()
      .then((r) => setRewards(activeRewards(r)))
      .catch(reporter("rewards-card"));
  }, []);
  useEffect(reload, [reload]);

  const startEdit = (r: Reward | null) => {
    setEditing(r ? r.id : "new");
    setName(r?.name ?? "");
    setCost(r ? String(r.cost) : "");
    setMessage("");
  };
  const save = async () => {
    const err = await saveReward(
      name,
      Number(cost),
      editing === "new" ? undefined : editing!,
    ).catch((e: unknown) => `Could not save: ${String(e)}`);
    if (err) return setMessage(err);
    setEditing(null);
    setMessage("");
    reload();
  };
  const spend = async (r: Reward) => {
    const res = await redeem(r.id).catch((e) => {
      reporter("rewards-card")(e);
      return null;
    });
    if (!res) return setMessage("Could not redeem");
    setMessage(res.ok ? `Redeemed ${r.name} for ${r.cost} Points` : "Not enough Points");
    if (res.ok) onSpent();
  };

  const btn = (
    label: string,
    onPress: () => void,
    testID: string,
    disabled = false,
    a11y?: string,
  ) => (
    <QButton
      testID={testID}
      label={label}
      accessibilityLabel={a11y}
      variant="secondary"
      onPress={onPress}
      disabled={disabled}
    />
  );
  const actions = { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm } as const;

  return (
    <QCard style={{ gap: spacing.md }}>
      <QText variant="title" accessibilityRole="header">
        Rewards
      </QText>
      {rewards.length === 0 && editing === null ? (
        <QText tone="muted">No Rewards yet. Add something to spend Points on.</QText>
      ) : null}
      {rewards.map((r) => (
        <View key={r.id} testID={`reward-${r.id}`} style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
            <QText style={{ flex: 1 }}>{r.name}</QText>
            <QText tone="muted">{r.cost} Points</QText>
          </View>
          <View style={actions}>
            {btn("Redeem", () => spend(r), "reward-redeem", points < r.cost, `Redeem ${r.name}`)}
            {btn("Edit", () => startEdit(r), "reward-edit", false, `Edit ${r.name}`)}
            {btn(
              "Archive",
              () => archiveReward(r.id).then(reload),
              "reward-archive",
              false,
              `Archive ${r.name}`,
            )}
          </View>
        </View>
      ))}
      {editing !== null ? (
        <View style={{ gap: spacing.sm }}>
          <QInput
            testID="reward-name"
            value={name}
            onChangeText={setName}
            placeholder="Reward name"
          />
          <QInput
            testID="reward-cost"
            value={cost}
            onChangeText={setCost}
            placeholder="Points cost"
            keyboardType="number-pad"
          />
          <View style={actions}>
            {btn("Save", save, "reward-save")}
            {btn("Cancel", () => setEditing(null), "reward-cancel")}
          </View>
        </View>
      ) : (
        <View style={actions}>{btn("Add Reward", () => startEdit(null), "reward-add")}</View>
      )}
      {message ? (
        <QText testID="reward-message" tone="muted" accessibilityLiveRegion="polite">
          {message}
        </QText>
      ) : null}
    </QCard>
  );
}

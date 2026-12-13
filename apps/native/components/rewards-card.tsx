import { reporter } from "@/lib/log";
import { Card } from "heroui-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { archiveReward, loadRewards, redeem, saveReward } from "@/lib/db/rewards";
import { activeRewards, type Reward } from "@/lib/rewards";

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

  const btn = (label: string, onPress: () => void, testID: string, disabled = false) => (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      className={`px-3 py-1 rounded-lg bg-surface ${disabled ? "opacity-40" : ""}`}
    >
      <Text className="text-foreground">{label}</Text>
    </Pressable>
  );

  return (
    <Card variant="secondary" className="p-4 gap-3 mb-4">
      <Card.Title>Rewards</Card.Title>
      {rewards.length === 0 && editing === null ? (
        <Text className="text-muted">No Rewards yet. Add something to spend Points on.</Text>
      ) : null}
      {rewards.map((r) => (
        <View key={r.id} testID={`reward-${r.id}`} className="gap-1">
          <View className="flex-row justify-between">
            <Text className="text-foreground flex-1">{r.name}</Text>
            <Text className="text-muted">{r.cost} Points</Text>
          </View>
          <View className="flex-row gap-2">
            {btn("Redeem", () => spend(r), "reward-redeem", points < r.cost)}
            {btn("Edit", () => startEdit(r), "reward-edit")}
            {btn("Archive", () => archiveReward(r.id).then(reload), "reward-archive")}
          </View>
        </View>
      ))}
      {editing !== null ? (
        <View className="gap-2">
          <TextInput
            testID="reward-name"
            value={name}
            onChangeText={setName}
            placeholder="Reward name"
            className="text-foreground border border-border rounded-lg px-3 py-2"
          />
          <TextInput
            testID="reward-cost"
            value={cost}
            onChangeText={setCost}
            placeholder="Points cost"
            keyboardType="number-pad"
            className="text-foreground border border-border rounded-lg px-3 py-2"
          />
          <View className="flex-row gap-2">
            {btn("Save", save, "reward-save")}
            {btn("Cancel", () => setEditing(null), "reward-cancel")}
          </View>
        </View>
      ) : (
        <View className="flex-row">{btn("Add Reward", () => startEdit(null), "reward-add")}</View>
      )}
      {message ? (
        <Text testID="reward-message" className="text-muted">
          {message}
        </Text>
      ) : null}
    </Card>
  );
}

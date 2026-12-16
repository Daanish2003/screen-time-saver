import { useCallback, useEffect, useState } from "react";
import { Switch, View } from "react-native";

import { QButton, QCard, QInput, QText } from "@/components/ui";
import { addCustomArea, loadAreas, setAreaHidden } from "@/lib/area-store";
import { MAX_CUSTOM_AREAS, type Area } from "@/lib/areas";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import { minTouchTarget, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

/** Settings card: hide or show each Area, and add up to two Areas of your own. */
export function AreaSettings() {
  const { colors } = useQuestTheme();
  const [areas, setAreas] = useState<Area[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => setAreas(await loadAreas(await habitDb())), []);
  useEffect(() => {
    Promise.resolve().then(reload).catch(reporter("areas"));
  }, [reload]);

  const custom = areas.filter((a) => !a.builtin).length;
  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label" accessibilityRole="header">
        Areas
      </QText>
      <QText variant="caption" tone="muted">
        Hide an Area you do not use. Its Habits stay; Today just stops listing it.
      </QText>
      {areas.map((a) => (
        <View
          key={a.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            minHeight: minTouchTarget,
            gap: spacing.md,
          }}
        >
          <QText style={{ flex: 1 }}>{a.name}</QText>
          <Switch
            testID={`area-visible-${a.id}`}
            accessibilityLabel={`Show ${a.name} on Today`}
            value={!a.hidden}
            trackColor={{ true: colors.primary }}
            onValueChange={async (visible) => {
              await setAreaHidden(await habitDb(), a.id, !visible, Date.now());
              await reload();
            }}
          />
        </View>
      ))}
      {custom < MAX_CUSTOM_AREAS ? (
        <View style={{ gap: spacing.sm }}>
          <QInput
            testID="area-name-input"
            placeholder="New Area name"
            value={name}
            onChangeText={setName}
          />
          {error ? <QText tone="muted">{error}</QText> : null}
          <QButton
            testID="area-add"
            label="Add Area"
            variant="secondary"
            onPress={async () => {
              const r = await addCustomArea(await habitDb(), name, Date.now());
              if (r.ok) {
                setName("");
                setError(null);
                await reload();
              } else setError(r.error);
            }}
          />
        </View>
      ) : (
        <QText variant="caption" tone="muted">
          You have added the most Areas of your own ({MAX_CUSTOM_AREAS}).
        </QText>
      )}
    </QCard>
  );
}

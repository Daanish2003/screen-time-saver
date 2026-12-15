import { useEffect, useState } from "react";
import { Switch, View } from "react-native";

import { QCard, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { authenticate } from "@/lib/journal-lock-runtime";
import {
  includeJournalInExport,
  isJournalLocked,
  setIncludeJournalInExport,
  setJournalLocked,
} from "@/lib/journal-store";
import { reporter } from "@/lib/log";
import { minTouchTarget, spacing } from "@/theme";
import { useQuestTheme } from "@/theme/use-theme";

export const JOURNAL_EXPORT_WARNING =
  "The export file is not encrypted. Anyone who gets the file can read your journal.";

/** Settings > Privacy: the journal lock (never exported) and the include-in-export switch. */
export function JournalSettings() {
  const { colors } = useQuestTheme();
  const [locked, setLocked] = useState(false);
  const [include, setInclude] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const db = await habitDb();
      setLocked(await isJournalLocked(db));
      setInclude(await includeJournalInExport(db));
    })().catch(reporter("journal-settings"));
  }, []);

  const row = (
    id: string,
    label: string,
    hint: string,
    value: boolean,
    onChange: (v: boolean) => void,
  ) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: minTouchTarget,
        gap: spacing.md,
      }}
    >
      <View style={{ flex: 1 }}>
        <QText>{label}</QText>
        <QText variant="caption" tone="muted">
          {hint}
        </QText>
      </View>
      <Switch
        testID={id}
        accessibilityLabel={label}
        value={value}
        trackColor={{ true: colors.primary }}
        onValueChange={onChange}
      />
    </View>
  );

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="label" accessibilityRole="header">
        Privacy
      </QText>
      {row(
        "journal-lock-toggle",
        "Lock the journal",
        "Ask for your phone PIN or fingerprint to open it.",
        locked,
        async (on) => {
          if (on) {
            const r = await authenticate("Turn on the journal lock");
            if (r !== "ok") {
              setNote(
                r === "unavailable"
                  ? "Set a screen lock or fingerprint on your phone first."
                  : "Could not confirm. The lock stays off.",
              );
              return;
            }
          }
          setNote(null);
          await setJournalLocked(await habitDb(), on);
          setLocked(on);
        },
      )}
      {row(
        "journal-export-toggle",
        "Include journal in export",
        "Off by default.",
        include,
        async (on) => {
          await setIncludeJournalInExport(await habitDb(), on);
          setInclude(on);
        },
      )}
      {include ? (
        <QText testID="journal-export-warning" tone="muted">
          {JOURNAL_EXPORT_WARNING}
        </QText>
      ) : null}
      {note ? <QText tone="muted">{note}</QText> : null}
    </QCard>
  );
}

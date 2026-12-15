import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";

import { QButton, QCard, QText } from "@/components/ui";
import { ImportError, exportData, importData, type ExportDb } from "@/lib/db/data-export";
import { getDb } from "@/lib/db/index";
import { mirrorAfterImport } from "@/lib/db/mirror-all";
import { reporter } from "@/lib/log";
import { spacing } from "@/theme";

async function exportDb(): Promise<ExportDb> {
  const db = await getDb();
  return {
    all: (sql, ...p) => db.getAllAsync(sql, ...(p as never[])),
    run: (sql, ...p) => db.runAsync(sql, ...(p as never[])).then(() => undefined),
    exec: (sql) => db.execAsync(sql),
  };
}

/** Export all data to one JSON file (share sheet) and import such a file back. */
export function DataTransfer({ onImported }: { onImported: () => void }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    setBusy(true);
    try {
      const text = await exportData(await exportDb());
      const file = new File(Paths.cache, `stillquest-export-${Date.now()}.json`);
      file.create({ overwrite: true });
      file.write(text);
      if (!(await Sharing.isAvailableAsync())) return setMessage(`Saved to ${file.uri}`);
      await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json" });
      setMessage("Export ready");
    } catch (e) {
      reporter("export")(e);
      setMessage("Could not export");
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    setBusy(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "text/*", "*/*"],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const text = await new File(picked.assets[0].uri).text();
      await importData(await exportDb(), text);
      await mirrorAfterImport();
      setMessage("Import complete");
      onImported();
    } catch (e) {
      reporter("import")(e);
      setMessage(e instanceof ImportError ? e.message : "Could not import this file");
    } finally {
      setBusy(false);
    }
  };

  return (
    <QCard style={{ gap: spacing.sm }}>
      <QText variant="title" accessibilityRole="header">
        Your data
      </QText>
      <QText tone="muted">
        Export everything to one file you keep. Import it on a new phone to restore Streaks, Points,
        history and settings.
      </QText>
      <QButton
        testID="export-data"
        label="Export data"
        variant="secondary"
        onPress={doExport}
        loading={busy}
      />
      <QButton
        testID="import-data"
        label="Import data"
        variant="ghost"
        onPress={doImport}
        loading={busy}
      />
      {message ? (
        <QText testID="data-transfer-message" tone="muted">
          {message}
        </QText>
      ) : null}
    </QCard>
  );
}

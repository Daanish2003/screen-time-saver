import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { QButton, QCard, QInput, QScreen, QText } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { reporter } from "@/lib/log";
import {
  addBook,
  finishBook,
  loadBooks,
  logReading,
  readingInsights,
  type Book,
  type ReadingInsights,
  type ReadingUnit,
} from "@/lib/reading-store";
import { dayOf } from "@/lib/usage";
import { spacing } from "@/theme";

/** Reading log: one active Book per reading Habit, pages or minutes per day, finished list. */
export default function Reading() {
  const [books, setBooks] = useState<Book[]>([]);
  const [insights, setInsights] = useState<ReadingInsights | null>(null);
  const [title, setTitle] = useState("");
  const [pageCount, setPageCount] = useState("");
  const [unit, setUnit] = useState<ReadingUnit>("pages");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const db = await habitDb();
    setBooks(await loadBooks(db));
    setInsights(await readingInsights(db));
  }, []);
  useEffect(() => {
    load().catch(reporter("reading"));
  }, [load]);

  const add = async () => {
    const count = pageCount.trim() ? Number(pageCount) : null;
    const r = await addBook(
      await habitDb(),
      { title, pageCount: count === null || Number.isNaN(count) ? 0 : count, unit },
      Date.now(),
    );
    setMessage(r.ok ? null : r.error);
    if (r.ok) {
      setTitle("");
      setPageCount("");
      await load();
    }
  };

  const log = async (b: Book) => {
    const v = Number(amounts[b.id]);
    if (!Number.isFinite(v) || v < 0 || !amounts[b.id]?.trim()) {
      return setMessage("Enter a number to log.");
    }
    await logReading(await habitDb(), b.id, v, dayOf(Date.now()), Date.now());
    setAmounts((a) => ({ ...a, [b.id]: "" }));
    setMessage("Logged. That counts as today's reading.");
    await load();
  };

  const active = books.filter((b) => b.status === "active");
  const finished = books.filter((b) => b.status === "finished");

  return (
    <QScreen>
      <Stack.Screen options={{ title: "Reading" }} />
      {active.map((b) => (
        <QCard key={b.id} style={{ gap: spacing.sm }}>
          <QText variant="title">{b.title}</QText>
          <QText tone="muted">
            {b.pageCount ? `${b.pageCount} pages` : "Reading now"}
          </QText>
          <QInput
            testID={`reading-amount-${b.id}`}
            keyboardType="numeric"
            placeholder="Pages or minutes today"
            value={amounts[b.id] ?? ""}
            onChangeText={(v) => setAmounts((a) => ({ ...a, [b.id]: v }))}
          />
          <QButton label="Log reading" onPress={() => log(b)} />
          <QButton
            label="Mark finished"
            onPress={async () => {
              await finishBook(await habitDb(), b.id, Date.now());
              await load();
            }}
          />
        </QCard>
      ))}

      <QCard style={{ gap: spacing.sm }}>
        <QText variant="title" accessibilityRole="header">
          Add a Book
        </QText>
        <QInput testID="reading-title" placeholder="Title" value={title} onChangeText={setTitle} />
        <QInput
          testID="reading-pages"
          keyboardType="numeric"
          placeholder="Page count (optional)"
          value={pageCount}
          onChangeText={setPageCount}
        />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <QButton
            label={unit === "pages" ? "Pages (selected)" : "Pages"}
            onPress={() => setUnit("pages")}
          />
          <QButton
            label={unit === "minutes" ? "Minutes (selected)" : "Minutes"}
            onPress={() => setUnit("minutes")}
          />
        </View>
        <QButton testID="reading-add" label="Add Book" onPress={add} />
        {message ? <QText tone="muted">{message}</QText> : null}
      </QCard>

      <QCard style={{ gap: spacing.xs }}>
        <QText variant="title">Insights</QText>
        <QText>Books finished: {insights?.booksFinished ?? 0}</QText>
        {(insights?.weekly ?? []).slice(-6).map((w) => (
          <QText key={`${w.weekStart}${w.unit}`} tone="muted">
            Week of {w.weekStart}: {w.total} {w.unit}
          </QText>
        ))}
      </QCard>

      {finished.length > 0 ? (
        <QCard style={{ gap: spacing.xs }}>
          <QText variant="title">Finished</QText>
          {finished.map((b) => (
            <QText key={b.id}>{b.title}</QText>
          ))}
        </QCard>
      ) : null}
    </QScreen>
  );
}

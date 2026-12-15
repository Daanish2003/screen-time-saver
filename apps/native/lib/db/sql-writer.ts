import type * as SQLite from "expo-sqlite";

/** The slice of a SQLite connection the pure insert helpers need; tests supply a better-sqlite3 one. */
export interface SqlWriter {
  run(sql: string, ...params: (string | number | null)[]): Promise<void>;
}

/** Adapts an expo-sqlite connection to a [SqlWriter]. */
export const sqlWriter = (db: SQLite.SQLiteDatabase): SqlWriter => ({
  run: (sql, ...params) => db.runAsync(sql, ...params).then(() => undefined),
});

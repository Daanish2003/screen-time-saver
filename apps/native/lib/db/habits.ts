import type { HabitDb } from "../habit-store";
import { getDb } from "./index";

/** The app database as a [HabitDb]; pass it to the functions in ../habit-store. */
export async function habitDb(): Promise<HabitDb> {
  const db = await getDb();
  return {
    run: (sql, ...p) => db.runAsync(sql, ...p).then(() => undefined),
    all: (sql, ...p) => db.getAllAsync(sql, ...p),
  };
}

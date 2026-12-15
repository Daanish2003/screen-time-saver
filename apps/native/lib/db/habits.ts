import type { SqlDb } from "./sql-writer";
import { sqlDb } from "./sql-writer";
import { getDb } from "./index";

/** The app database as a [SqlDb]; pass it to the functions in ../habit-store. */
export async function habitDb(): Promise<SqlDb> {
  return sqlDb(await getDb());
}

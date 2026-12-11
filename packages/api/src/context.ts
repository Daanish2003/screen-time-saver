import type { Session } from "@screen-time-saver/auth";
import type { Database } from "@screen-time-saver/db";

export type Context = {
  session: Session | null;
  db: Database;
};

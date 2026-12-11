import { createAuth } from "@screen-time-saver/auth";
import { createDb } from "@screen-time-saver/db";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db);

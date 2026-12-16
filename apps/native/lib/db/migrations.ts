/** Append-only list: index + 1 is the schema version stored in PRAGMA user_version. */
export const MIGRATIONS: string[] = [
  `CREATE TABLE block_event (
    at_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    outcome TEXT NOT NULL,
    reason TEXT,
    PRIMARY KEY (at_millis, pkg)
  )`,
  // Rules (ticket #23). A Block is in at most one Group; rows carry updated_at for later sync-free edits.
  `CREATE TABLE app_group (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE block (
    pkg TEXT PRIMARY KEY NOT NULL,
    label TEXT,
    group_id TEXT REFERENCES app_group(id) ON DELETE SET NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Usage (ticket #23): raw Stays (pruned after 90 days) rolled into daily per-app totals.
  `CREATE TABLE stay (
    start_millis INTEGER NOT NULL,
    end_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    PRIMARY KEY (start_millis, pkg)
  );
  CREATE TABLE daily_usage (
    day TEXT NOT NULL,
    pkg TEXT NOT NULL,
    ms INTEGER NOT NULL,
    opens INTEGER NOT NULL,
    PRIMARY KEY (day, pkg)
  )`,
  // Focus Sessions (ticket #26): one row per finished session, keyed by start time so drains are idempotent.
  `CREATE TABLE focus_session (
    start_millis INTEGER PRIMARY KEY NOT NULL,
    mode TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    planned_ms INTEGER NOT NULL,
    actual_ms INTEGER NOT NULL,
    outcome TEXT NOT NULL
  )`,
  // Limits (ticket #24): a Daily Limit (minutes) or Open Limit (opens, optional minutes per open)
  // on one app or one Group.
  `CREATE TABLE limit_rule (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('minutes', 'opens')),
    value INTEGER NOT NULL CHECK (value > 0),
    per_open INTEGER,
    pkg TEXT,
    group_id TEXT REFERENCES app_group(id) ON DELETE CASCADE,
    updated_at INTEGER NOT NULL,
    CHECK ((pkg IS NULL) <> (group_id IS NULL))
  )`,
  // Progress (ticket #27): the append-only Award ledger (triggers refuse edits and deletes; a
  // redemption is a negative-Points row) and unlocked Badges. (reason, source_id) is unique so
  // re-evaluating never double-awards. Quest progress, Streak and Level are derived, not stored.
  `CREATE TABLE award (
    id TEXT PRIMARY KEY NOT NULL,
    at_millis INTEGER NOT NULL,
    xp INTEGER NOT NULL,
    points INTEGER NOT NULL,
    reason TEXT NOT NULL,
    source_id TEXT NOT NULL,
    UNIQUE (reason, source_id)
  );
  CREATE TRIGGER award_no_update BEFORE UPDATE ON award
    BEGIN SELECT RAISE(ABORT, 'award is append-only'); END;
  CREATE TRIGGER award_no_delete BEFORE DELETE ON award
    BEGIN SELECT RAISE(ABORT, 'award is append-only'); END;
  CREATE TABLE badge_unlocked (
    badge_id TEXT PRIMARY KEY NOT NULL,
    at_millis INTEGER NOT NULL
  )`,
  // Rewards (ticket #28): editable/archivable Rewards, and a nullable reward_id on the ledger so a
  // redemption (negative Points) points at its Reward. ALTER ADD COLUMN leaves the append-only
  // triggers intact.
  `CREATE TABLE IF NOT EXISTS reward (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    cost INTEGER NOT NULL CHECK (cost > 0),
    archived INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `ALTER TABLE award ADD COLUMN reward_id TEXT`,
  // Schedules and Pause mode (ticket #25). days is ISO weekday digits ("12345"); an end before the
  // start runs overnight. A Pause period is open (end_millis NULL) while Pause is on; the service closes it and it is drained here.
  `CREATE TABLE schedule (
    id TEXT PRIMARY KEY NOT NULL,
    days TEXT NOT NULL,
    start_min INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
    end_min INTEGER NOT NULL CHECK (end_min BETWEEN 0 AND 1439 AND end_min <> start_min),
    mode TEXT NOT NULL CHECK (mode IN ('FOCUS', 'BEAST')),
    pkg TEXT,
    group_id TEXT REFERENCES app_group(id) ON DELETE CASCADE,
    enabled INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    CHECK ((pkg IS NULL) <> (group_id IS NULL))
  );
  CREATE TABLE pause_period (
    start_millis INTEGER PRIMARY KEY NOT NULL,
    end_millis INTEGER -- NULL while Pause is on
  )`,
  // Nudges (ticket #29): one row per Nudge shown, written when it ends. The XP bonus is an Award
  // in the ledger (reason NUDGE_RESPONSE), so this table only feeds Insights.
  `CREATE TABLE nudge (
    at_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    trigger TEXT NOT NULL CHECK (trigger IN ('CONTINUOUS', 'OPENS')),
    outcome TEXT NOT NULL CHECK (outcome IN ('ACCEPTED', 'DISMISSED', 'LEFT', 'IGNORED')),
    bonus INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (at_millis, pkg)
  )`,
  // Settings (ticket #31): key/value rows, the source of truth for the owner's tunable rules.
  // The service holds a mirror (SharedPreferences) rewritten from here on every change and app open.
  `CREATE TABLE setting (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  )`,
  // `trigger` is an SQL keyword; rename it so no query has to remember to quote it (existing DBs keep their rows).
  `ALTER TABLE nudge RENAME COLUMN "trigger" TO trigger_kind`,
  // Weekly boss (ticket #60): one row per week (Monday date), client-generated UUID id. The boss
  // reward is an Award (reason BOSS); freeze purchases/uses are Awards too, so no freeze table.
  `CREATE TABLE boss_progress (
    id TEXT PRIMARY KEY NOT NULL,
    week TEXT NOT NULL UNIQUE,
    boss_id TEXT NOT NULL,
    progress INTEGER NOT NULL CHECK (progress >= 0),
    target INTEGER NOT NULL CHECK (target > 0),
    defeated_at INTEGER,
    updated_at INTEGER NOT NULL
  )`,
  // Intent check-in (ticket #62): the optional "what will you do in this app?" note typed on the
  // block screen. Local only: never part of any network path.
  `CREATE TABLE intent_note (
    id TEXT PRIMARY KEY NOT NULL,
    at_millis INTEGER NOT NULL,
    pkg TEXT NOT NULL,
    note TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (at_millis, pkg)
  )`,
  // Progress events (SPEC-v3, ticket #72): every event the shared progress module has taken, from
  // any source (Habits, Reset, Blocker). (type, source_id) is unique so recording is idempotent.
  // Per-source Streaks and the Identity score are derived from this table.
  `CREATE TABLE progress_event (
    type TEXT NOT NULL,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    at_millis INTEGER NOT NULL,
    PRIMARY KEY (type, source_id)
  )`,
  // Reset module (SPEC-v3 section 5, ticket #76). `start` is the local date of day 1; group_id,
  // pkgs (JSON array) and schedule_id say what the program cuts (rules are written by #77) and are
  // plain text, not foreign keys, so deleting a Group never breaks history. The Trigger table is
  // named urge_trigger because `trigger` is an SQL keyword; presets live in code, only owner
  // additions are stored. Urge intensity is 1 to 5.
  `CREATE TABLE reset_program (
    id TEXT PRIMARY KEY NOT NULL,
    length INTEGER NOT NULL CHECK (length IN (3, 7, 14)),
    start TEXT NOT NULL,
    group_id TEXT,
    pkgs TEXT NOT NULL DEFAULT '[]',
    schedule_id TEXT,
    replacement TEXT,
    status TEXT NOT NULL CHECK (status IN ('active', 'completed', 'abandoned')),
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE reset_day (
    program_id TEXT NOT NULL REFERENCES reset_program (id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    result TEXT NOT NULL CHECK (result IN ('held', 'slipped')),
    PRIMARY KEY (program_id, date)
  );
  CREATE TABLE urge (
    id TEXT PRIMARY KEY NOT NULL,
    logged_at INTEGER NOT NULL,
    trigger_name TEXT NOT NULL,
    intensity INTEGER NOT NULL CHECK (intensity BETWEEN 1 AND 5),
    outcome TEXT NOT NULL CHECK (outcome IN ('resisted', 'gave_in')),
    note TEXT,
    pkg TEXT
  );
  CREATE TABLE urge_trigger (
    name TEXT PRIMARY KEY NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  // Habits (SPEC-v3, ticket #73): the single Identity row, Habits and their daily logs. A Habit's
  // Cue is cue_kind plus cue_value (time "HH:MM", place text, or the id of the Habit it follows).
  // At most one log per Habit per local day; a full log upgrades a Starter one.
  `CREATE TABLE identity (
    id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE habit (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    identity_id INTEGER NOT NULL REFERENCES identity (id),
    cue_kind TEXT NOT NULL CHECK (cue_kind IN ('none', 'time', 'place', 'after')),
    cue_value TEXT,
    starter TEXT NOT NULL,
    full_version TEXT NOT NULL,
    active_days TEXT NOT NULL,
    reward_note TEXT,
    archived_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE habit_log (
    habit_id TEXT NOT NULL REFERENCES habit (id),
    day TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('starter', 'full')),
    logged_at INTEGER NOT NULL,
    PRIMARY KEY (habit_id, day)
  )`,
  // Habit gate (SPEC-v3 section 6, ticket #75): a Block locked until a Habit is done today.
  `CREATE TABLE block_gate (
    pkg TEXT PRIMARY KEY NOT NULL,
    habit_id TEXT NOT NULL REFERENCES habit (id)
  )`,
  // Reset rules (SPEC-v3 section 6, ticket #77): the Blocker rules a Reset program created, so ending
  // it removes exactly those and never rules the owner already had. kind: 'block' (ref = pkg) or
  // 'schedule' (ref = schedule id).
  `CREATE TABLE reset_created (
    program_id TEXT NOT NULL REFERENCES reset_program (id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('block', 'schedule')),
    ref TEXT NOT NULL,
    PRIMARY KEY (program_id, kind, ref)
  )`,
  // v3.3: Weekly review (week_start is the local Monday) and per-Habit reminder opt-in.
  `CREATE TABLE weekly_review (
    week_start TEXT PRIMARY KEY NOT NULL,
    note TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE weekly_review_choice (
    week_start TEXT NOT NULL REFERENCES weekly_review (week_start),
    habit_id TEXT NOT NULL REFERENCES habit (id),
    choice TEXT NOT NULL CHECK (choice IN ('keep', 'shrink', 'grow')),
    PRIMARY KEY (week_start, habit_id)
  );
  CREATE TABLE habit_reminder (
    habit_id TEXT PRIMARY KEY NOT NULL REFERENCES habit (id),
    enabled INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  // v4 Areas (SPEC-v4 section 5, ticket #123): Areas group Habits. Additive: existing Habits get the
  // column default 'mind'; nothing is dropped or rewritten. (SQLite cannot add a REFERENCES column
  // with a non-NULL default, so habit.area_id is a plain text link to area.id.)
  `CREATE TABLE area (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    builtin INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  INSERT INTO area (id, name, builtin, hidden, position, created_at, updated_at) VALUES
    ('body', 'Body', 1, 0, 0, 0, 0),
    ('mind', 'Mind', 1, 0, 1, 0, 0),
    ('craft', 'Craft', 1, 0, 2, 0, 0),
    ('people', 'People', 1, 0, 3, 0, 0),
    ('money', 'Money', 1, 0, 4, 0, 0);
  ALTER TABLE habit ADD COLUMN area_id TEXT NOT NULL DEFAULT 'mind'`,
  // v4 Measurements (SPEC-v4 section 6, ticket #126): one optional number per Habit, plus its
  // entries (one per Habit per local day). Additive: nothing existing is touched.
  `CREATE TABLE measurement (
    habit_id TEXT PRIMARY KEY NOT NULL REFERENCES habit (id),
    unit TEXT NOT NULL,
    cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly')),
    direction TEXT NOT NULL CHECK (direction IN ('up', 'down', 'maintain')),
    target REAL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE measurement_entry (
    habit_id TEXT NOT NULL REFERENCES habit (id),
    day TEXT NOT NULL,
    value REAL NOT NULL,
    logged_at INTEGER NOT NULL,
    PRIMARY KEY (habit_id, day)
  )`,
  // v4 Goals (SPEC-v4 section 8, ticket #136): a Goal with up to 5 milestones and linked Habits.
  // Additive. Dropping or pausing only changes goal.status; goal_habit rows stay.
  `CREATE TABLE goal (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    area_id TEXT NOT NULL,
    target_date TEXT,
    status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'dropped', 'finished')),
    finished_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE goal_milestone (
    id TEXT PRIMARY KEY NOT NULL,
    goal_id TEXT NOT NULL REFERENCES goal (id),
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    done_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE goal_habit (
    goal_id TEXT NOT NULL REFERENCES goal (id),
    habit_id TEXT NOT NULL REFERENCES habit (id),
    PRIMARY KEY (goal_id, habit_id)
  )`,
  // v4 Projects (SPEC-v4 Craft, ticket #130): a Project per novel. Its words Habit carries a words
  // Measurement; chapters is a plain counter. Additive: nothing existing is touched.
  `CREATE TABLE project (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    words_per_day INTEGER NOT NULL,
    chapters INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'finished')),
    habit_id TEXT NOT NULL REFERENCES habit (id),
    posting_habit_id TEXT REFERENCES habit (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Area Identity line (#124): an optional "I am someone who" sentence per Area.
  `ALTER TABLE area ADD COLUMN identity_line TEXT`,

  // v4 Journal (SPEC-v4 section 7, ticket #128): one private entry per local day. Additive.
  // Entry text is read only by the Journal screen and the opt-in export.
  `CREATE TABLE journal_entry (
    day TEXT PRIMARY KEY NOT NULL,
    went_well TEXT NOT NULL DEFAULT '',
    was_hard TEXT NOT NULL DEFAULT '',
    will_change TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    tag TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,

  // v4 Life wheel (SPEC-v4 section 8, ticket #137): monthly Area ratings, the Monthly review and the
  // yearly focus word. Additive; month is YYYY-MM and year is YYYY in local time.
  `CREATE TABLE life_wheel_rating (
    month TEXT NOT NULL,
    area_id TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 10),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (month, area_id)
  );
  CREATE TABLE monthly_review (
    month TEXT PRIMARY KEY NOT NULL,
    focus TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE yearly_focus (
    year TEXT PRIMARY KEY NOT NULL,
    word TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,

  // v4 Mood and energy check-in (SPEC-v4 section 9, ticket #133). Additive: up to three rows a day
  // (enforced by the store); the day counts once toward the Mood check-in Habit and its XP.
  `CREATE TABLE mood_checkin (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    at_millis INTEGER NOT NULL,
    mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 5),
    energy INTEGER NOT NULL CHECK (energy BETWEEN 1 AND 5),
    note TEXT
  )`,
  // v4 Sleep log (SPEC-v4 section 9, ticket #132): one row per morning (the wake day). Additive.
  // The duration also lands as the Sleep Habit's Measurement; this row keeps the times and rating.
  `CREATE TABLE sleep_log (
    day TEXT PRIMARY KEY NOT NULL,
    bedtime TEXT NOT NULL,
    wake_time TEXT NOT NULL,
    rest INTEGER NOT NULL CHECK (rest BETWEEN 1 AND 5),
    minutes INTEGER NOT NULL CHECK (minutes > 0),
    updated_at INTEGER NOT NULL
  )`,
  // v4 Reading log (SPEC-v4 Craft, ticket #131): a Book on a reading Habit. One active Book per
  // Habit is enforced by the unique partial index. Additive.
  `CREATE TABLE book (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    page_count INTEGER,
    status TEXT NOT NULL CHECK (status IN ('active', 'finished')),
    habit_id TEXT NOT NULL REFERENCES habit (id),
    finished_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX book_one_active ON book (habit_id) WHERE status = 'active'`,

  // v4 Craft, People and Money extras (ticket #135). Additive. habit_id is the Habit a Focus
  // Session was labelled with (set once its minutes were logged); reach_out_name holds up to ten
  // typed names for the Reach out Habit (no contacts access).
  `ALTER TABLE focus_session ADD COLUMN habit_id TEXT`,
  `CREATE TABLE reach_out_name (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,

  // v4 Body and Mind extras (SPEC-v4 section 9, ticket #134). Additive: the workout type chip
  // (walk, run, strength, other) saved beside a workout's measurement entry for that day.
  `CREATE TABLE workout_entry (
    habit_id TEXT NOT NULL,
    day TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('walk', 'run', 'strength', 'other')),
    PRIMARY KEY (habit_id, day)
  )`,

  // v4 prompt sets (SPEC-v4 section 7, ticket #129). Additive: a Habit may carry a prompt set, and
  // answering one saves a Journal reflection tagged with its Area. Private like journal_entry.
  `CREATE TABLE habit_prompt_set (
    habit_id TEXT PRIMARY KEY NOT NULL REFERENCES habit (id),
    set_id TEXT NOT NULL
  );
  CREATE TABLE journal_reflection (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    set_id TEXT NOT NULL,
    area_id TEXT NOT NULL,
    habit_id TEXT,
    a1 TEXT NOT NULL DEFAULT '',
    a2 TEXT NOT NULL DEFAULT '',
    a3 TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  // Progress events keep what Area Stats, the XP caps and Starter XP are derived from (SPEC-v4
  // section 9): the Area, the Habit level, a backfill flag and a Goal's creation time. Older rows
  // keep NULL and count as before (no Area, full level, not backfill).
  `ALTER TABLE progress_event ADD COLUMN area TEXT`,
  `ALTER TABLE progress_event ADD COLUMN level TEXT`,
  `ALTER TABLE progress_event ADD COLUMN backfill INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE progress_event ADD COLUMN goal_created_millis INTEGER`,
  // Sites (SPEC-v5, ticket #148): a bare domain that covers its subdomains. Kept apart from block
  // (package names) so Limits, Streak and usage code never see a Site.
  `CREATE TABLE site (
    domain TEXT PRIMARY KEY NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Urges from a Site block screen keep the domain (SPEC-v5, ticket #151); pkg stays for apps.
  `ALTER TABLE urge ADD COLUMN site TEXT`,
  // Sites join Groups and Reset programs (SPEC-v5, ticket #153). Like block.group_id, a Site has at
  // most one Group; a program keeps its cut Sites apart from its cut packages.
  `ALTER TABLE site ADD COLUMN group_id TEXT;
  ALTER TABLE reset_program ADD COLUMN sites TEXT NOT NULL DEFAULT '[]'`,
];

/** The slice of a SQLite connection that migrations need (adapted from expo-sqlite in ./index). */
export interface MigratableDb {
  getUserVersion(): Promise<number>;
  setUserVersion(version: number): Promise<void>;
  exec(sql: string): Promise<void>;
}

export async function migrate(db: MigratableDb, migrations: string[] = MIGRATIONS): Promise<void> {
  const current = await db.getUserVersion();
  for (let i = current; i < migrations.length; i++) {
    // One transaction per migration: a mid-failure rolls back both the schema change and the
    // version bump (SQLite keeps user_version in the transactional header).
    await db.exec("BEGIN");
    try {
      await db.exec(migrations[i]);
      await db.setUserVersion(i + 1);
      await db.exec("COMMIT");
    } catch (e) {
      await db.exec("ROLLBACK").catch(() => {});
      throw e;
    }
  }
}

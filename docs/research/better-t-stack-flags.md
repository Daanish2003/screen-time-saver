# Better-T-Stack flags for Expo + Hono + Drizzle + Postgres + Better-Auth (no web frontend)

Answers issue #3. Researched 2026-12-11 from the official Better-T-Stack docs. The scaffolder was NOT run; the command below is derived from the docs and should be checked with `--dry-run` before use.

## Recommended command

```bash
bunx create-better-t-stack@latest screen-time-saver \
  --frontend native-uniwind \
  --backend hono \
  --runtime bun \
  --api trpc \
  --database postgres \
  --orm drizzle \
  --auth better-auth \
  --addons turborepo biome \
  --package-manager bun \
  --db-setup none \
  --examples none \
  --dry-run   # drop once validated
```

Notes on each choice:

| Requirement | Flag | Source |
|---|---|---|
| No web frontend, Expo app | `--frontend native-uniwind` (native values: `native-bare`, `native-uniwind`, `native-unistyles`; passing no web value gives native-only) | [Options](https://better-t-stack.dev/docs/cli/options) |
| Hono | `--backend hono` | [CLI](https://better-t-stack.dev/docs/cli) |
| Bun | `--runtime bun` and `--package-manager bun` | [CLI](https://better-t-stack.dev/docs/cli) |
| Drizzle + Postgres | `--database postgres --orm drizzle` | [Compatibility](https://better-t-stack.dev/docs/cli/compatibility) |
| Better-Auth | `--auth better-auth` | [CLI](https://better-t-stack.dev/docs/cli) |
| Turborepo + Biome | `--addons turborepo biome` | [Options](https://better-t-stack.dev/docs/cli/options) |
| API layer | `--api trpc` (or `orpc`); both support native frameworks. Not specified in the issue, so a choice is needed; `none` is also allowed | [Compatibility](https://better-t-stack.dev/docs/cli/compatibility) |

`--db-setup` accepts `none, turso, d1, neon, supabase, prisma-postgres, planetscale, mongodb-atlas, docker`. For Postgres: neon, supabase, prisma-postgres, planetscale, docker. Pick per hosting decision; `none` skips provisioning.

## Compatibility constraints relevant here

- Only one native framework per project; web + one native is allowed (so native-only is valid).
- Better-Auth requires a backend other than `none`, and with a database it requires an ORM. Satisfied.
- A database requires an ORM and vice versa. Postgres works with Drizzle or Prisma (MongoDB does not work with Drizzle).
- tRPC and oRPC both support native frameworks.
- Web deploy, PWA, Tauri and Electrobun need a web frontend: unavailable in a native-only project. Do not pass them.
- Task runners `turborepo`, `nx`, `vite-plus` are mutually exclusive; only one. Biome is not mentioned on the compatibility page, so no documented conflict.
- `--runtime workers` requires Hono and rules out Docker db-setup; not needed here (bun chosen).
- `--yolo` bypasses validation; avoid.
- Polar payments require Better-Auth and a web frontend "or no frontend selected"; unclear for native-only. Not used.
- The default stack (`--yes`) is tanstack-router, hono, sqlite, drizzle, better-auth, turborepo, so it must be overridden.

Sources: [Compatibility](https://better-t-stack.dev/docs/cli/compatibility), [CLI](https://better-t-stack.dev/docs/cli), [Options](https://better-t-stack.dev/docs/cli/options), [Docs home](https://better-t-stack.dev/docs).

## What the generated repo contains

From [Project Structure](https://better-t-stack.dev/docs/project-structure) for native + Hono server:

```text
apps/server/   src/index.ts, src/routers/index.ts (Hono), src/lib/{trpc,context,auth}.ts,
               src/db/{index.ts,schema/auth.ts}, drizzle.config.ts, drizzle/, .env.schema, src/env.ts
apps/native/   Expo Router app/ ((tabs), _layout.tsx, index.tsx), components/, lib/, assets/,
               utils/trpc.ts (or orpc.ts), app.json, .env.schema, src/env.ts
packages/      config/ (always), api/, auth/, db/ (infra/ only for Cloudflare/Prisma deploy)
root           package.json, bts.jsonc, bunfig.toml, turbo.json, README.md
```

The page does not list the internal files of `packages/api`, `packages/auth`, `packages/db`.

## Gaps and caveats

- Docs do not document Better-Auth native (Expo) client setup with a non-Convex Hono backend; the only Expo/Better-Auth mention is for `--backend convex`. Verify the generated `apps/native` auth wiring after scaffolding.
- The Project Structure page says `apps/native` is created "only with NativeWind or Unistyles", which omits the `native-uniwind` name. Treat as stale wording; confirm with `--dry-run` or a scratch scaffold.
- Docs were read through a summarizing fetch tool, not raw pages; re-check flag values against `create-better-t-stack --help` before relying on them.
- Suggested next step: run the command in a scratch directory outside this repo with `--dry-run`, then for real, and compare the output to the tree above.

# Screen Time Saver

A personal, local-first, Android-only screen-time app. Everything lives on the phone: no server, no account. See [SPEC.md](SPEC.md) for the build spec and [GLOSSARY.md](GLOSSARY.md) for the vocabulary.

## Stack

Expo (React Native, custom dev build), uniwind, heroui-native, Turborepo, Bun, Oxlint, Oxfmt. The blocking module is a local Expo module written in Kotlin.

## Develop

```bash
bun install
bun run dev:native      # Metro dev server
bun run check-types
bun run check           # Oxlint + Oxfmt (check only; `bun run format` writes)
```

`apps/native` is the app; `packages/config` holds shared TypeScript config.

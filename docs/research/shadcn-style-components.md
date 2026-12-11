# Can shadcn-style components work in this Expo and uniwind app?

Research for issue #12. Date: 2026-12-11.

## Short answer

Yes. The native equivalent of shadcn/ui is **React Native Reusables** (RNR). It officially supports Uniwind and installs through a CLI built on the shadcn CLI. It can sit next to heroui-native. The two libraries share semantic CSS variable names (`--background`, `--accent`, `--muted`, `--border`, `--foreground`) but mean different things by them, so the theme needs a deliberate plan.

## Facts about this repo (apps/native/package.json)

expo ~58.1.0, react-native 0.88.1, react 19.3.0, uniwind ^1.14.1, tailwindcss ^4.3.5, heroui-native ^1.0.11, tailwind-merge ^3.7.0, tailwind-variants ^3.3.1, react-native-reanimated 4.7.1, react-native-svg 15.16.0. `global.css` imports `tailwindcss`, `uniwind`, `heroui-native/styles`. `metro.config.js` uses `withUniwindConfig`, itself wrapped by `withVarlockMetroConfig`.

## What shadcn/ui is

shadcn/ui describes itself as "not a component library": a code distribution platform where a CLI copies component source into your project and you own it (https://ui.shadcn.com/docs). The page does not mention React Native.

## The native equivalent: React Native Reusables

- Docs intro (repo source `apps/docs/content/docs/index.mdx` in founded-labs/react-native-reusables): "not a component library. It is how you build your component library." It follows shadcn/ui's styling, structure and naming, and supports **both NativeWind and Uniwind**.
- Differences from shadcn: built on RN Primitives (`@rn-primitives/*`, a port of Radix), needs a `PortalHost` for menus/dialogs/popovers, uses `react-native-reanimated` for animation, styles each element directly because `Text` does not inherit, and some components (e.g. DropdownMenu) are driven by `ref`.
- CLI (`cli.mdx`): `init` (templates `minimal`, `minimal-uniwind`, `clerk-auth`), `add` (`--styling-library nativewind|uniwind` overrides auto-detection; also `-y`, `-o`, `-p`, `-a`), and `doctor`. `add` uses the shadcn CLI under the hood.
- A dedicated Uniwind registry exists at `https://reactnativereusables.com/r/uniwind/<component>.json` (repo paths `apps/docs/public/r/uniwind/` and `packages/registry/src/uniwind/components/ui/`). Example: the uniwind `button` imports `cva` from class-variance-authority, `cn` from a local util, and `TextClassContext` from the `text` registry item.

## Compatibility with Uniwind and this Expo version

- Uniwind: supported by RNR (above). Uniwind supports Tailwind 4 only (https://docs.uniwind.dev/quickstart.md); this repo already has it.
- Expo / React Native versions: **not documented.** RNR's registry package pins expo ~56, react-native 0.85.3, react-native-reanimated ~4.3.1, uniwind ^1.6.3, `@rn-primitives/*` 1.5.2 (`packages/registry/package.json`). Expo's docs list SDK 58 as RN 0.88 / React 19.3 (https://docs.expo.dev/versions/latest/). No primary source says RNR is tested on SDK 58, so treat it as "likely works, unverified". The components are plain React Native plus JS primitives, but verify on a device.
- Uniwind's quickstart does not state Expo/RN version requirements either.

## Coexistence with heroui-native

Works in principle, with three points to manage.

1. **Token name collision (main risk).** `heroui-native/styles` defines `--background`, `--foreground`, `--accent`, `--muted`, `--border`, `--surface`, etc. (https://heroui.com/en/docs/native/getting-started/theming). shadcn/RNR uses the same names with different roles, plus `--primary`, `--card`, `--popover`, `--secondary`, `--destructive`, `--input`, `--ring` (RNR `customization.mdx`). Defining both sets in one `global.css` will make one library's components look wrong. (heroui's docs describe `--muted` and `--accent` by role only loosely; the collision on names is certain, the exact visual effect needs testing.)
2. **Portals.** heroui-native's provider already mounts its own `PortalHost`. RNR's overlay components need `PortalHost` from `@rn-primitives/portal`. heroui's portal page does not address coexistence, so these are separate systems; each library's overlays must use its own host. Untested.
3. **Provider order.** `HeroUINativeProvider` must be inside an outermost `GestureHandlerRootView` with `flex: 1` (heroui quick-start). RNR's host goes last among providers.

heroui-native peers already satisfied here: reanimated, gesture-handler, worklets, safe-area-context, svg, tailwind-variants, tailwind-merge.

## Install and theme: documented steps

RNR's manual install page is written around NativeWind (`inlineRem`, `tailwind.config.js`, `tailwindcss-animate`). Those NativeWind steps do not apply to Uniwind. For Uniwind the documented route is the CLI:

- `add <component> --styling-library uniwind` through the RNR CLI (see https://reactnativereusables.com/docs/cli for the exact package invocation; not confirmed here). Run `doctor` afterwards.
- Dependencies the registry components use: `class-variance-authority`, `clsx`, `tailwind-merge`, `@rn-primitives/portal` plus per-component `@rn-primitives/*`, `lucide-react-native` for icons, and a `cn` helper (`clsx` + `tailwind-merge`). Uniwind does not dedupe conflicting classes, so `tailwind-merge` is needed (https://docs.uniwind.dev/migration-from-nativewind.md).
- Uniwind theming is CSS-first: variables under `@layer theme { :root { @variant light {...} @variant dark {...} } }`, exposed to utilities with `@theme inline { --color-x: var(--x); }` (https://docs.uniwind.dev/theming/global-css.md, heroui theming page).
- Uniwind's `rem` default is 16px, matching RNR's `inlineRem: 16`.
- Third-party components without `className`: `withUniwind` (https://docs.uniwind.dev/components/other-components.md).
- Uniwind docs say `withUniwindConfig` must be the outermost Metro wrapper; this repo wraps it in `withVarlockMetroConfig`. Not a new problem, but check it if Metro misbehaves.

## Recommendation (one path)

Use **React Native Reusables via its CLI with `--styling-library uniwind`**, and keep heroui-native. Resolve the token collision explicitly: let heroui-native own the shared names (`--background`, `--foreground`, `--accent`, `--muted`, `--border`) and, since you own the copied RNR source, either rename the shadcn tokens the RNR components use or alias them to heroui's in `@layer theme` (for example map RNR `primary` to heroui `accent`). Mount RNR's `PortalHost` once in the root layout beside `HeroUINativeProvider`. Start with simple components (button, card, input) and verify on iOS and Android on SDK 58 before adopting overlay components.

## Unverified / open

- RNR on Expo SDK 58 / RN 0.88 with `@rn-primitives` 1.5.2 and React 19.3.
- Exact CLI package invocation, and whether `add` writes the Uniwind CSS-variable setup or only `init` does. The RNR docs site is client-rendered, so this was read from repo sources.
- RNR portal plus heroui portal behaviour together.

## Sources

- https://ui.shadcn.com/docs
- https://github.com/founded-labs/react-native-reusables (`apps/docs/content/docs/{index,cli,customization,installation/*}.mdx`, `packages/registry/package.json`, `packages/registry/src/uniwind/`, `apps/docs/public/r/uniwind/`)
- https://docs.uniwind.dev/ (quickstart, migration-from-nativewind, theming/global-css, components/other-components)
- https://heroui.com/en/docs/native/getting-started/ (quick-start, theming, portal, styling)
- https://docs.expo.dev/versions/latest/

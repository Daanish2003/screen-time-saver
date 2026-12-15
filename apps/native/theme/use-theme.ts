import { useReducedMotion } from "react-native-reanimated";
import { useUniwind } from "uniwind";

import { paletteFor, resolveTheme, type Palette, type ThemeName } from "./colors";

/**
 * Active Quest Map palette. Follows the app theme (system by default, or the You tab toggle),
 * which Uniwind tracks, so the palette and the rest of the app always agree.
 */
export function useQuestTheme(): { name: ThemeName; colors: Palette; reduceMotion: boolean } {
  const { theme } = useUniwind();
  const reduceMotion = useReducedMotion();
  return { name: resolveTheme(theme), colors: paletteFor(theme), reduceMotion };
}

import { useColorScheme } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { paletteFor, resolveTheme, type Palette, type ThemeName } from "./colors";

/** Active Quest Map palette; follows the system light/dark setting. */
export function useQuestTheme(): { name: ThemeName; colors: Palette; reduceMotion: boolean } {
  const scheme = useColorScheme();
  const reduceMotion = useReducedMotion();
  return { name: resolveTheme(scheme), colors: paletteFor(scheme), reduceMotion };
}

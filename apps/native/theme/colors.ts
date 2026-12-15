/**
 * One modern look (shadcn / Apple): neutral surfaces, hairline borders, one indigo accent.
 * Success green and danger red are for status only. Light or dark follows the phone.
 * Every key exists in both themes. Mo the fox keeps its own warm `fox*` colours.
 */
export const palettes = {
  light: {
    background: "#FAFAFA",
    surface: "#FFFFFF",
    surfaceMuted: "#F4F4F5",
    border: "#E4E4E7",
    text: "#09090B",
    textMuted: "#71717A",
    primary: "#6366F1",
    onPrimary: "#FFFFFF",
    secondary: "#EEF2FF",
    onSecondary: "#3730A3",
    success: "#16A34A",
    warning: "#B45309",
    danger: "#DC2626",
    onDanger: "#FFFFFF",
    trail: "#E4E4E7",
    shadow: "0 1px 2px rgba(9, 9, 11, 0.06)",
    fox: "#E8772E",
    foxBelly: "#FFF1E0",
    foxInk: "#2B2118",
  },
  dark: {
    background: "#09090B",
    surface: "#111113",
    surfaceMuted: "#18181B",
    border: "#27272A",
    text: "#FAFAFA",
    textMuted: "#A1A1AA",
    primary: "#818CF8",
    onPrimary: "#0B0B14",
    secondary: "#1B1A3A",
    onSecondary: "#C7D2FE",
    success: "#4ADE80",
    warning: "#FBBF24",
    danger: "#F87171",
    onDanger: "#1A0509",
    trail: "#27272A",
    shadow: "0 0 0 rgba(0, 0, 0, 0)",
    fox: "#F29A55",
    foxBelly: "#FBE3C6",
    foxInk: "#17130F",
  },
} as const;

export type ThemeName = keyof typeof palettes;
export type Palette = { [K in keyof (typeof palettes)["light"]]: string };

/** Map the system colour scheme (which may be null/undefined/"unspecified") to a theme. */
export function resolveTheme(scheme: string | null | undefined): ThemeName {
  return scheme === "dark" ? "dark" : "light";
}

export function paletteFor(scheme: string | null | undefined): Palette {
  return palettes[resolveTheme(scheme)];
}

function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** WCAG contrast ratio of two #RRGGBB colours. */
export function contrastRatio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

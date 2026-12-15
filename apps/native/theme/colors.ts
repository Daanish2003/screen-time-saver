/** Quest Map palette: light pastel and its dark variant. Every key exists in both. */
export const palettes = {
  light: {
    background: "#FBF6EC",
    surface: "#FFFFFF",
    surfaceMuted: "#F1E9D8",
    border: "#E3D8C0",
    text: "#2B2118",
    textMuted: "#6B5B49",
    primary: "#E8772E",
    onPrimary: "#2B1606",
    secondary: "#DDEFD9",
    onSecondary: "#1F3A1B",
    success: "#3F9B4F",
    warning: "#C98A12",
    danger: "#C23A32",
    onDanger: "#FFFFFF",
    trail: "#F2C79B",
    fox: "#E8772E",
    foxBelly: "#FFF1E0",
    foxInk: "#2B2118",
  },
  dark: {
    background: "#17130F",
    surface: "#241E17",
    surfaceMuted: "#2E261D",
    border: "#43382B",
    text: "#F6EDDC",
    textMuted: "#BBAA92",
    primary: "#F29A55",
    onPrimary: "#2B1606",
    secondary: "#24382A",
    onSecondary: "#D6EBD1",
    success: "#7CCB8A",
    warning: "#E3B34D",
    danger: "#F08178",
    onDanger: "#2B0A07",
    trail: "#5A4128",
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

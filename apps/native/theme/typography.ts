/** Sizes scale with the system font size (allowFontScaling is on by default); the cap prevents layout break. */
export const type = {
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  label: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700" },
  display: { fontSize: 34, lineHeight: 40, fontWeight: "800" },
} as const;

export type TypeVariant = keyof typeof type;
/** Largest system font scale the layouts are designed for. */
export const maxFontSizeMultiplier = 2;

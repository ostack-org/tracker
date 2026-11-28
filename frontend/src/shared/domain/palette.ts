// The named colours every theme defines (as --c-<name>), for things people
// colour themselves, such as statuses. A name rather than a hex value keeps
// them right in light and dark themes.
export const paletteColors = [
  'blue',
  'cyan',
  'teal',
  'green',
  'yellow',
  'orange',
  'red',
  'pink',
  'purple',
  'slate',
] as const;
export type PaletteColor = (typeof paletteColors)[number];
export const isPaletteColor = (c: unknown): c is PaletteColor =>
  paletteColors.includes(c as PaletteColor);

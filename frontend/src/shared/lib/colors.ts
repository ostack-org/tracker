// Stable colours for things without one of their own (people, spaces, epics).
export const tokenColors = (...names: string[]) => names.map((n) => `var(--c-${n})`);

/** The same seed always picks the same colour; salt separates the palettes' choices. */
export function pickColor(seed: string, palette: string[], salt: number): string {
  return palette[
    [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, salt) % palette.length
  ]!;
}

const general = tokenColors('purple', 'blue', 'green', 'orange', 'cyan', 'pink', 'teal', 'yellow');
export const colorFor = (seed: string) => pickColor(seed, general, 11);

/** Fixed colours a person can assign to things they create. */
export const swatches = [
  '#3b7be0',
  '#8b5cf6',
  '#2f9e64',
  '#d9701c',
  '#d0343f',
  '#0b8bb5',
  '#b88400',
  '#0f8a7c',
  '#c43f95',
  '#8b8e95',
];

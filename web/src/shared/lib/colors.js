// @ts-check
// Stable colours for things without one of their own (people, spaces, epics).

/** @param {...string} names */
export const tokenColors = (...names) => names.map((n) => `var(--c-${n})`);

/**
 * The same seed always picks the same colour; salt separates the palettes' choices.
 * @param {string} seed
 * @param {string[]} palette
 * @param {number} salt
 * @returns {string}
 */
export function pickColor(seed, palette, salt) {
  return palette[
    [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, salt) % palette.length
  ];
}

const general = tokenColors('purple', 'blue', 'green', 'orange', 'cyan', 'pink', 'teal', 'yellow');
/** @param {string} seed */
export const colorFor = (seed) => pickColor(seed, general, 11);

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

// @ts-check
// The named colours every theme defines (as --c-<name>), for things people
// colour themselves, such as statuses. A name rather than a hex value keeps
// them right in light and dark themes.
export const paletteColors = /** @type {const} */ ([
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
]);

/** @typedef {(typeof paletteColors)[number]} PaletteColor */

/**
 * @param {unknown} c
 * @returns {c is PaletteColor}
 */
export const isPaletteColor = (c) => paletteColors.includes(/** @type {PaletteColor} */ (c));

// @ts-check
// A tone is one of the status colour families a theme defines, or a palette colour.
import { isPaletteColor } from '../../domain/palette.js';

/** @typedef {'todo' | 'prog' | 'done' | import('../../domain/palette.js').PaletteColor} Tone */

/** @param {Tone} t */
export const softTone = (t) =>
  isPaletteColor(t)
    ? { background: `color-mix(in srgb, var(--c-${t}) 16%, transparent)`, color: `var(--c-${t})` }
    : { background: `var(--${t}-bg)`, color: `var(--${t}-text)` };

/** @param {Tone} t */
export const boldTone = (t) =>
  isPaletteColor(t)
    ? { background: `var(--c-${t})`, color: 'var(--on-palette)' }
    : { background: `var(--${t}-bold)`, color: `var(--${t}-bold-text)` };

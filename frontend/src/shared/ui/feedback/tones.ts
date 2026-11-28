import { isPaletteColor, type PaletteColor } from '@/shared/domain/palette';

/** The status colour families a theme defines, or a palette colour. */
export type Tone = 'todo' | 'prog' | 'done' | PaletteColor;
export const softTone = (t: Tone) =>
  isPaletteColor(t)
    ? { background: `color-mix(in srgb, var(--c-${t}) 16%, transparent)`, color: `var(--c-${t})` }
    : { background: `var(--${t}-bg)`, color: `var(--${t}-text)` };
export const boldTone = (t: Tone) =>
  isPaletteColor(t)
    ? { background: `var(--c-${t})`, color: 'var(--on-palette)' }
    : { background: `var(--${t}-bold)`, color: `var(--${t}-bold-text)` };

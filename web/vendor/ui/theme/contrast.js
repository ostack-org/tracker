// @ts-check
// WCAG contrast of the theme tokens. Pure: it is given a theme file's text and
// reads the tokens from it, so a test can hold every theme to the ratios.

/** Pairs of tokens that are drawn together, and the ratio each needs. */
export const pairs = {
  /** Text: WCAG 1.4.3, 4.5:1. */
  text: [
    ['text', ['surface', 'sunken', 'panel', 'card', 'nav', 'column', 'raised', 'overlay', 'input']],
    ['subtle', ['surface', 'sunken', 'panel', 'card', 'nav', 'column']],
    ['subtlest', ['surface', 'sunken', 'panel', 'card', 'nav', 'column']],
    ['link', ['surface', 'sunken', 'panel', 'card']],
    ['danger', ['surface', 'sunken', 'panel', 'card', 'danger-bg']],
    ['warning', ['surface', 'sunken', 'panel', 'card']],
    ['success', ['surface', 'sunken', 'panel', 'card']],
    ['selected-text', ['selected', 'selected-hover']],
    ['on-brand', ['brand', 'brand-hover']],
    ['todo-text', ['todo-bg']],
    ['prog-text', ['prog-bg']],
    ['done-text', ['done-bg']],
    ['todo-bold-text', ['todo-bold']],
    ['prog-bold-text', ['prog-bold']],
    ['done-bold-text', ['done-bold']],
  ],
  /** Boundaries and indicators: WCAG 1.4.11, 3:1. */
  ui: [
    ['border-input', ['input', 'surface']],
    ['focus', ['surface', 'sunken', 'panel', 'card', 'input']],
  ],
};
export const needs = { text: 4.5, ui: 3 };

/** @param {string} css @returns {Map<string, string>} */
export function tokens(css) {
  const found = new Map();
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) found.set(m[1].slice(2), m[2].trim());
  return found;
}

/** @param {Map<string, string>} t @param {string} name @returns {[number, number, number] | null} */
function rgb(t, name, depth = 0) {
  const v = t.get(name);
  if (!v || depth > 4) return null;
  const ref = v.match(/^var\(--([\w-]+)\)$/);
  if (ref) return rgb(t, ref[1], depth + 1);
  const h = v.match(/^#([0-9a-f]{6})$/i);
  if (!h) return null;
  const n = parseInt(h[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** @param {[number, number, number]} c */
function luminance(c) {
  const [r, g, b] = c.map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {Map<string, string>} t @param {string} fg @param {string} bg @returns {number | null} */
export function ratio(t, fg, bg) {
  const a = rgb(t, fg);
  const b = rgb(t, bg);
  if (!a || !b) return null;
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pair below its ratio. @param {string} css @returns {string[]} */
export function failures(css) {
  const t = tokens(css);
  const out = [];
  for (const kind of /** @type {const} */ (['text', 'ui'])) {
    for (const [fg, bgs] of pairs[kind]) {
      for (const bg of bgs) {
        const r = ratio(t, fg, bg);
        if (r !== null && r < needs[kind]) out.push(`${fg} on ${bg}: ${r.toFixed(2)}:1, needs ${needs[kind]}:1`);
      }
    }
  }
  // Initials on an avatar: the palette colour shaded toward black by --avatar-keep.
  const keep = parseFloat(t.get('avatar-keep') ?? '100') / 100;
  for (const name of t.keys()) {
    if (!name.startsWith('c-')) continue;
    const c = rgb(t, name);
    if (!c) continue;
    const shaded = new Map(t).set('shaded', `#${c.map((x) => Math.round(x * keep).toString(16).padStart(2, '0')).join('')}`);
    const r = ratio(shaded, 'on-palette', 'shaded');
    if (r !== null && r < needs.text) out.push(`avatar initials on ${name}: ${r.toFixed(2)}:1, needs ${needs.text}:1`);
  }
  // Text on each solid palette colour.
  for (const name of t.keys()) {
    if (!name.startsWith('c-')) continue;
    const r = ratio(t, 'on-palette', name);
    if (r !== null && r < needs.ui) out.push(`on-palette on ${name}: ${r.toFixed(2)}:1, needs ${needs.ui}:1`);
  }
  return out;
}

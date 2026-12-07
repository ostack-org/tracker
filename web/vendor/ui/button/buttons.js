// @ts-check
// Buttons are classes, not a component: <button type="button" class="btn
// btn-primary"> or <a href="…" class="btn"> (the router takes over the link).
// Variants: btn-primary, btn-subtle, btn-danger; sizes btn-sm and btn-lg;
// btn-icon (square, give it an aria-label), btn-compact (28px square for dense
// rows), btn-selected.
//
// The primary button's hover light follows the pointer. One listener on the
// document sets --x and --y straight on the button, so moving never re-renders.
// The light overhangs the button by 40% on each side, so positions are given in
// its box.

/**
 * @param {number} offset
 * @param {number} size
 */
const inLayer = (offset, size) => (((offset / size + 0.4) / 1.8) * 100).toFixed(1);

document.addEventListener(
  'pointermove',
  (e) => {
    const el = e.target instanceof Element ? e.target.closest('.btn-primary') : null;
    if (!(el instanceof HTMLElement)) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--x', `${inLayer(e.clientX - r.left, r.width)}%`);
    el.style.setProperty('--y', `${inLayer(e.clientY - r.top, r.height)}%`);
  },
  { passive: true },
);

/**
 * The class list for a button, for templates that choose a variant at run time.
 * @param {{ variant?: 'neutral' | 'primary' | 'subtle' | 'danger', size?: 'md' | 'sm' | 'lg', icon?: boolean, compact?: boolean, selected?: boolean }} [options]
 */
export const btn = ({ variant = 'neutral', size = 'md', icon, compact, selected } = {}) =>
  [
    'btn',
    variant !== 'neutral' && `btn-${variant}`,
    size !== 'md' && `btn-${size}`,
    icon && 'btn-icon',
    compact && 'btn-compact',
    selected && 'btn-selected',
  ]
    .filter(Boolean)
    .join(' ');

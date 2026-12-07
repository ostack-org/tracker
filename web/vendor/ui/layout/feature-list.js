// @ts-check
// A few points, each with an icon. delay staggers them where the list fades in
// line by line (.pitch-line in motion.css).
import { html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

/**
 * @param {readonly import('./feature.js').Feature[]} points
 * @param {{ delay?: number, class?: string }} [options]
 */
export const featureList = (points, { delay = 0, class: cls = '' } = {}) =>
  html`<ul class=${`space-y-2.5 ${cls}`}>
    ${points.map(
      (pt, i) => html`<li class="pitch-line flex items-start gap-2.5 text-sm text-subtle" style=${{ '--i': i + delay }}>
        <span
          class="mt-px flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text"
          ><ui-icon name=${pt.icon} size="14"></ui-icon></span
        >
        ${pt.text}
      </li>`,
    )}
  </ul>`;

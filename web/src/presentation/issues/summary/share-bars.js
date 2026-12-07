// @ts-check
// Rows of a label (drawn by .label) beside its share of all the work.
//   <share-bars .rows=${…} heading="Type" bar-heading="Distribution" color="var(--brand)" label-width="narrow" .label=${(row) => …}>
import { Component, define, each, html } from '@ostack/core/reactive/index.js';

export class ShareBars extends Component {
  static props = {
    /** @type {{ key: string, n: number, pct: number }[]} */
    rows: [],
    heading: '',
    barHeading: '',
    color: '',
    labelWidth: /** @type {'narrow' | 'wide'} */ ('narrow'),
    /** @type {((row: any) => unknown) | null} */
    label: null,
  };

  setup() {
    this.classList.add('grid', 'items-center', 'gap-x-4', 'gap-y-3', 'text-sm');
    const p = this.props;
    const label = p.label.peek();
    return html`<span class="text-xs font-semibold text-subtle">${p.heading}</span
      ><span class="text-xs font-semibold text-subtle">${p.barHeading}</span>
      ${each(
        p.rows,
        (r) => r.key,
        (r) => html`${label?.(r)}
          <div class="h-6 overflow-hidden rounded-md bg-neutral" title=${`${r.n} work items`}>
            <div
              class="flex h-full items-center rounded-md px-2 text-xs font-semibold text-[var(--on-accent)]"
              style=${() => ({ background: p.color(), width: `${Math.max(r.pct, 8)}%` })}
            >
              ${r.pct}%
            </div>
          </div>`,
      )}`;
  }
}
define('share-bars', ShareBars);

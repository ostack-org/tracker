// @ts-check
// A donut by status, coloured by category.
import { Component, computed, define, each, html, svg } from '@ostack/core/reactive/index.js';
import { countByStatus } from '@/domain/issues/summary.js';
import './dashboard-card.js';

/** @type {Record<import('@/domain/issues/types.js').Category, string[]>} */
const tones = {
  todo: ['var(--c-slate)', 'var(--border-bold)', 'var(--subtlest)'],
  in_progress: ['var(--bar-prog)', 'var(--c-orange)', 'var(--c-purple)'],
  done: ['var(--c-green)', 'var(--c-teal)', 'var(--c-yellow)'],
};
const R = 70;
const C = 2 * Math.PI * R;

class StatusOverview extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [] };

  setup() {
    this.classList.add('contents');
    const cards = this.props.cards;
    /** Statuses of one category take that category's shades in turn. */
    const statuses = computed(() => {
      /** @type {Partial<Record<import('@/domain/issues/types.js').Category, number>>} */
      const used = {};
      return countByStatus(cards()).map((s) => ({
        ...s,
        color: tones[s.category][(used[s.category] = (used[s.category] ?? -1) + 1) % 3],
      }));
    });
    const arcs = computed(() => {
      let off = 0;
      const total = cards().length || 1;
      return statuses().map((s) => {
        const len = (s.n / total) * C;
        const a = { ...s, dash: `${Math.max(len - 2, 0.01)} ${C}`, off: -off };
        off += len;
        return a;
      });
    });

    return html`<dashboard-card title="Status overview" hint="Get a snapshot of the status of your work items.">
      <div class="flex items-center gap-8 max-sm:flex-col">
        <svg viewBox="0 0 180 180" class="size-48 shrink-0" role="img" aria-label=${() => `${cards().length} work items by status`}>
          <circle cx="90" cy="90" r=${R} fill="none" style=${{ stroke: 'var(--bar-todo)' }} stroke-width="18" stroke-linecap="butt"></circle>
          ${each(
            arcs,
            (a) => a.name,
            (a) => svg`<circle
              cx="90"
              cy="90"
              r=${R}
              fill="none"
              style=${() => ({ stroke: a.color })}
              stroke-width="18"
              stroke-linecap="butt"
              stroke-dasharray=${() => a.dash}
              stroke-dashoffset=${() => a.off}
              transform="rotate(-90 90 90)"
            ><title>${() => `${a.name}: ${a.n}`}</title></circle>`,
          )}
          <text x="90" y="88" text-anchor="middle" style=${{ fill: 'var(--text)', 'font-size': '28px', 'font-weight': '600' }}>
            ${() => cards().length}
          </text>
          <text x="90" y="110" text-anchor="middle" style=${{ fill: 'var(--subtle)', 'font-size': '12px' }}>Total work items</text>
        </svg>
        <ul class="space-y-2 text-sm">
          ${each(
            statuses,
            (s) => s.name,
            (s) => html`<li class="flex items-center gap-2">
              <span class="size-3 rounded-[3px]" style=${() => ({ background: s.color })}></span
              ><span class="text-text">${() => `${s.name}: ${s.n}`}</span>
            </li>`,
          )}
        </ul>
      </div>
    </dashboard-card>`;
  }
}
define('status-overview', StatusOverview);

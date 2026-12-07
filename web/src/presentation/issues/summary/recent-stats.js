// @ts-check
import { Component, computed, define, each, html } from '@ostack/core/reactive/index.js';
import { recentActivity } from '@/domain/issues/summary.js';

class RecentStats extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [] };

  setup() {
    this.classList.add(...'mb-4 grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1'.split(' '));
    const now = Date.now();
    const stats = computed(() => {
      const n = recentActivity(this.props.cards(), now);
      return [
        { icon: 'circle-check', n: n.completed, label: 'completed' },
        { icon: 'pencil', n: n.updated, label: 'updated' },
        { icon: 'file-plus2', n: n.created, label: 'created' },
      ];
    });
    return html`${each(
      stats,
      (s) => s.label,
      (s) => html`<div class="card flex items-center gap-3">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-selected text-selected-text"
          ><ui-icon name=${s.icon} size="20"></ui-icon
        ></span>
        <div>
          <div class="font-semibold text-text">${() => s.n} ${s.label}</div>
          <div class="text-sm text-subtle">in the last 7 days</div>
        </div>
      </div>`,
    )}`;
  }
}
define('recent-stats', RecentStats);

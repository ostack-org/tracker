// @ts-check
import { Component, computed, define, each, html } from '@ostack/core/reactive/index.js';
import { countByPriority } from '@/domain/issues/summary.js';
import '../marks/priority-icon.js';
import './dashboard-card.js';

/** @type {Record<string, string>} */
const colors = {
  Highest: 'var(--c-red)',
  High: 'var(--c-pink)',
  Medium: 'var(--c-orange)',
  Low: 'var(--c-blue)',
  Lowest: 'var(--c-cyan)',
};

class PriorityBreakdown extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [] };

  setup() {
    this.classList.add('contents');
    const priorities = computed(() => countByPriority(this.props.cards()));
    const max = computed(() => Math.max(1, ...priorities().map((p) => p.n)));

    return html`<dashboard-card title="Priority breakdown" hint="Get a holistic view of how work is being prioritized.">
      <div class="flex h-48 items-end gap-4 border-b border-border pb-px">
        ${each(
          priorities,
          (p) => p.name,
          (p) => html`<div class="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span class="text-xs text-subtle">${() => p.n}</span>
            <div
              class="w-full max-w-14 rounded-t-md"
              style=${() => ({ height: `${(p.n / max()) * 85}%`, background: colors[p.name] ?? 'var(--c-slate)' })}
              title=${() => `${p.name}: ${p.n}`}
            ></div>
          </div>`,
        )}
      </div>
      <div class="mt-2 flex gap-4">
        ${each(
          priorities,
          (p) => p.name,
          (p) => html`<div class="flex flex-1 items-center justify-center gap-1 text-xs text-subtle">
            <priority-icon priority=${p.name} size="14"></priority-icon>${p.name}
          </div>`,
        )}
      </div>
    </dashboard-card>`;
  }
}
define('priority-breakdown', PriorityBreakdown);

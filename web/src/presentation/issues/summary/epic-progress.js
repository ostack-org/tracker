// @ts-check
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { progressByParent } from '@/domain/issues/summary.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import '../marks/type-icon.js';
import './dashboard-card.js';

/** @param {number} part @param {number} whole */
const percent = (part, whole) => (100 * part) / whole;

class EpicProgress extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [] };

  setup() {
    this.classList.add('contents');
    const { openIssue } = useIssueLink();
    const epics = computed(() => progressByParent(this.props.cards()));

    return html`${when(
      () => epics().length > 0,
      () => html`<dashboard-card
        class="lg:col-span-2"
        title="Epic progress"
        hint="See how your epics are progressing at a glance."
      >
        <div class="space-y-3">
          ${each(
            epics,
            (e) => e.key,
            (e) => html`<div class="grid grid-cols-[minmax(0,240px)_1fr] items-center gap-4 text-sm">
              <button type="button" class="flex min-w-0 items-center gap-2 text-left" @click=${() => openIssue(e.key)}>
                <type-icon type="Epic"></type-icon><span class="truncate text-text hover:underline">${() => e.title}</span>
              </button>
              <div
                class="flex h-6 overflow-hidden rounded-md bg-bar-todo"
                title=${() => `${e.done} done, ${e.prog} in progress, ${e.n - e.done - e.prog} to do`}
              >
                <div
                  class="flex items-center bg-bar-done px-1.5 text-xs font-semibold text-[var(--on-accent)]"
                  style=${() => ({ width: `${percent(e.done, e.n)}%` })}
                >
                  ${() => (e.done ? `${Math.round(percent(e.done, e.n))}%` : '')}
                </div>
                <div class="bg-bar-prog" style=${() => ({ width: `${percent(e.prog, e.n)}%` })}></div>
              </div>
            </div>`,
          )}
        </div>
      </dashboard-card>`,
    )}`;
  }
}
define('epic-progress', EpicProgress);

// @ts-check
// A section's name, dates, counts and sprint actions.
import { html } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { dayMonth } from '@/shared/lib/format.js';
import { sprintActions } from './sprint-actions.js';

const counts = /** @type {const} */ ([
  { tone: 'todo', title: 'To do' },
  { tone: 'prog', title: 'In progress' },
  { tone: 'done', title: 'Done' },
]);

/**
 * @param {import('@/application/boards/useBacklogPlan.js').BacklogList} list
 * @param {import('./context.js').BacklogContext} ctx
 */
export function sectionHeader(list, ctx) {
  const { plan, collapsed } = ctx;
  const toggle = () => collapsed.update((c) => ({ ...c, [list.id]: !c[list.id] }));
  const n = list.all.length;
  return html`<header class="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 pl-1">
    <button type="button" class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} w-6`} aria-label=${() => (collapsed()[list.id] ? 'Expand' : 'Collapse')} @click=${toggle}>
      <ui-icon name=${() => (collapsed()[list.id] ? 'chevron-right' : 'chevron-down')} size="16"></ui-icon>
    </button>
    <h2 class="section-title">${list.sprint?.name ?? 'Backlog'}</h2>
    ${list.sprint?.start_at ? html`<span class="text-sm text-subtle">${dayMonth(list.sprint.start_at)} – ${dayMonth(list.sprint.end_at ?? '')}</span>` : ''}
    <span class="text-sm text-subtle">(${n} work item${n === 1 ? '' : 's'})</span>
    ${list.sprint?.goal ? html`<span class="min-w-0 truncate text-sm text-subtlest">${list.sprint.goal}</span>` : ''}
    <div class="ml-auto flex items-center gap-1">
      ${counts.map((c) => html`<ui-lozenge tone=${c.tone} class="min-w-5 justify-center rounded-full" title=${c.title}>${list.counts[c.tone]}</ui-lozenge>`)}
      ${() => (plan.canEdit() ? sprintActions(list, ctx) : '')}
    </div>
  </header>`;
}

// @ts-check
// A sprint's buttons, or Create sprint on the backlog.
import { html } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';

/**
 * @param {import('@/application/boards/useBacklogPlan.js').BacklogList} list
 * @param {import('./context.js').BacklogContext} ctx
 */
export function sprintActions(list, ctx) {
  const { plan, sprintForm, boardLink } = ctx;
  const { hasActive, createSprint, deleteSprint } = plan;
  const s = list.sprint;
  if (!s)
    return html`<button type="button" class=${`${btn()} ml-1`} .disabled=${createSprint.pending} @click=${() => createSprint.mutate(undefined)}>Create sprint</button>`;
  return html`${s.state === 'future'
      ? html`<button
          type="button"
          class=${`${btn()} ml-1`}
          .disabled=${() => hasActive() || !list.all.length}
          title=${() => (hasActive() ? 'Complete the active sprint first' : !list.all.length ? 'Add work items to start this sprint' : '')}
          @click=${() => sprintForm.open(s)}
        >
          Start sprint
        </button>`
      : html`<a href=${boardLink()} class=${`${btn()} ml-1`}>Complete sprint</a>`}
    <ui-popover
      align="end"
      .width=${180}
      .trigger=${() => html`<button type="button" class=${btn({ variant: 'subtle', icon: true })} aria-label="Sprint actions">
        <ui-icon name="ellipsis" size="16"></ui-icon>
      </button>`}
      .content=${(/** @type {() => void} */ close) => html`${menuItem({ onClick: () => (close(), sprintForm.open(s, true)) }, 'Edit sprint')}${s.state === 'future'
          ? menuItem({ onClick: () => (close(), deleteSprint.mutate(s.id)) }, 'Delete sprint')
          : ''}`}
    ></ui-popover>`;
}

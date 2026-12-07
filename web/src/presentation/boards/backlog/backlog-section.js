// @ts-check
// A sprint, or the backlog itself, as a drop target for cards.
//   <backlog-section .list=${backlogList}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { useBacklogContext } from './context.js';
import { dropMarker } from '../board/cards.js';
import { backlogMoveMenu } from './move-menu.js';
import { backlogRow } from './backlog-row.js';
import { quickAddForm } from './quick-add-form.js';
import { sectionHeader } from './section-header.js';

class BacklogSection extends Component {
  static props = { list: /** @type {import('@/application/boards/useBacklogPlan.js').BacklogList | null} */ (null) };

  setup() {
    this.classList.add('block', 'rounded-lg', 'bg-sunken', 'p-2');
    const ctx = useBacklogContext(this);
    const { plan, drag, quick, collapsed } = ctx;
    const l = () => /** @type {import('@/application/boards/useBacklogPlan.js').BacklogList} */ (this.props.list());
    this.addEventListener('dragover', (e) => drag.move(e, l().id));
    this.addEventListener('dragleave', drag.leave);
    this.addEventListener('drop', (e) => (e.preventDefault(), ctx.drop(l().id)));

    return html`${() => sectionHeader(l(), ctx)}
      ${when(
        () => !collapsed()[l().id],
        () => html`<div class="mt-1">
          <div class=${() => `overflow-hidden rounded-md border ${drag.over()?.list === l().id ? 'border-brand' : 'border-border'}`}>
            ${() =>
              l().cards.map(
                (c) => html`${when(() => drag.markerAt(l().id, l().cards, c.key), dropMarker)}
                  <div
                    data-row
                    data-card=${c.key}
                    .draggable=${() => plan.canEdit()}
                    class=${() => (drag.dragging() === c.key ? 'opacity-40' : '')}
                    @dragstart=${(/** @type {DragEvent} */ e) => drag.start(e, c.key, l().id)}
                    @dragend=${drag.end}
                  >
                    ${backlogRow(c, ctx.org(), plan.canEdit, (m) => plan.error.set(m), plan.canEdit() ? backlogMoveMenu(c, l().id, ctx) : null)}
                  </div>`,
              )}
            ${when(() => drag.markerAt(l().id, l().cards, null), dropMarker)}
            ${when(
              () => !l().cards.length,
              () => html`<div class="border-2 border-dashed border-border bg-surface px-3 py-5 text-center text-sm text-subtle">
                ${() => (plan.filter.active() ? 'No work items match your filters' : l().sprint ? 'Plan your sprint: drag work items here from the backlog, or create new ones.' : 'Your backlog is empty.')}
              </div>`,
            )}
          </div>
          ${() =>
            plan.canEdit()
              ? quick.list() === l().id
                ? quickAddForm(l().id, ctx)
                : html`<button type="button" class=${`${btn({ variant: 'subtle' })} mt-1 w-full justify-start`} @click=${() => quick.open(l().id)}>
                    <ui-icon name="plus" size="16"></ui-icon> Create
                  </button>`
              : ''}
        </div>`,
      )}`;
  }
}
define('backlog-section', BacklogSection);

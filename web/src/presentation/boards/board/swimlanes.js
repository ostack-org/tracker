// @ts-check
// Columns split into one row per assignee.
//   <swim-lanes .boardColumns=${…} .columns=${…} .visible=${cards}>
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { assigneeLanes, inLane } from '@/domain/boards/columns.js';
import { useBoardContext } from './context.js';
import { cardWithMarker, dropMarker } from './cards.js';

/** One lane's cards in one column; a card keeps its column, not its lane, as the list it comes from. */
function swimlaneCell(/** @type {string} */ list, /** @type {string} */ column, /** @type {() => import('@/domain/issues/types.js').Card[]} */ cards, /** @type {import('./context.js').BoardContext} */ ctx) {
  const { drag } = ctx;
  return html`<div
    class=${() => `flex min-h-16 min-w-[270px] flex-1 basis-0 flex-col gap-1 rounded-md bg-column p-1 ${drag.over()?.list === list ? 'outline-2 outline-dashed outline-brand' : ''}`}
    @dragover=${(/** @type {DragEvent} */ e) => drag.move(e, list)}
    @dragleave=${drag.leave}
    @drop=${(/** @type {Event} */ e) => (e.preventDefault(), ctx.drop(column, cards()))}
  >
    ${() => cards().map((c) => cardWithMarker(c, list, cards(), ctx, true))}
    ${when(() => drag.markerAt(list, cards(), null), dropMarker)}
  </div>`;
}

class Swimlanes extends Component {
  static props = {
    boardColumns: /** @type {import('@/domain/boards/types.js').Column[]} */ ([]),
    columns: /** @type {Record<string, import('@/domain/boards/columns.js').ColumnCards>} */ ({}),
    visible: /** @type {import('@/domain/issues/types.js').Card[]} */ ([]),
  };

  setup() {
    this.classList.add('block', 'min-h-0', 'flex-1', 'overflow-auto', 'px-6', 'pb-6');
    const ctx = useBoardContext(this);
    const { boardColumns, columns, visible } = this.props;
    const collapsed = signal(/** @type {Record<string, boolean>} */ ({}));
    const lanes = computed(() => assigneeLanes(visible()));
    /** @param {string} lane @param {string} column */
    const laneCards = (lane, column) => inLane(columns()[column]?.flat ?? [], lane);

    return html`<div class="flex gap-2">
        ${each(
          boardColumns,
          (c) => c.id,
          (col) => html`<div class="min-w-[270px] flex-1 basis-0 rounded-t-xl bg-column px-3 py-2.5 text-sm font-semibold text-text">
            ${() => col.name} <span class="ml-1">${() => columns()[col.id]?.count}</span>
          </div>`,
        )}
      </div>
      ${each(
        lanes,
        (l) => l.id,
        (lane) => html`<section class="mt-2">
          <button
            type="button"
            class="flex items-center gap-2 rounded-md px-1 py-1.5 text-sm font-semibold text-text hover:bg-hover"
            @click=${() => collapsed.update((c) => ({ ...c, [lane.id]: !c[lane.id] }))}
          >
            <ui-icon name=${() => (collapsed()[lane.id] ? 'chevron-right' : 'chevron-down')} size="16"></ui-icon>
            ${lane.person?.display_name ?? 'Unassigned'}
            <span class="font-normal text-subtle">(${lane.count} work item${lane.count === 1 ? '' : 's'})</span>
          </button>
          ${when(
            () => !collapsed()[lane.id],
            () => html`<div class="flex gap-2">
              ${boardColumns.peek().map((col) => swimlaneCell(`${lane.id}:${col.id}`, col.id, () => laneCards(lane.id, col.id), ctx))}
            </div>`,
          )}
        </section>`,
      )}`;
  }
}
define('swim-lanes', Swimlanes);

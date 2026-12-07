// @ts-check
// The board's columns side by side.
//   <board-columns .boardColumns=${cols} .columns=${record} ?truncated=${…} @create=${…}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import './board-column.js';

class BoardColumns extends Component {
  static props = {
    boardColumns: /** @type {import('@/domain/boards/types.js').Column[]} */ ([]),
    columns: /** @type {Record<string, import('@/domain/boards/columns.js').ColumnCards>} */ ({}),
    truncated: false,
  };

  setup() {
    this.classList.add(...'flex min-h-0 flex-1 gap-2 overflow-x-auto px-6 pb-4 max-sm:px-4'.split(' '));
    const { boardColumns, columns, truncated } = this.props;
    return html`${each(
        boardColumns,
        (c) => c.id,
        (col) => html`<board-column
          .column=${col}
          .cards=${computed(() => columns()[col.id])}
          ?first=${() => boardColumns()[0]?.id === col.id}
          @create=${() => this.emit('create')}
        ></board-column>`,
      )}
      ${when(truncated, () => html`<p class="self-end text-xs text-subtlest">Showing the first 1000 work items.</p>`)}`;
  }
}
define('board-columns', BoardColumns);

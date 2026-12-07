// @ts-check
// One column: its cards, loose then grouped under parents, and a drop target.
//   <board-column .column=${col} .cards=${columnCards} ?first=${i === 0} @create=${…}>
import { Component, computed, define, effect, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { columnTone, overLimit } from '@/domain/boards/columns.js';
import { useBoardContext } from './context.js';
import { cardWithMarker, dropMarker, subtaskGroup } from './cards.js';

class BoardColumn extends Component {
  static props = {
    column: /** @type {import('@/domain/boards/types.js').Column | null} */ (null),
    cards: /** @type {import('@/domain/boards/columns.js').ColumnCards | undefined} */ (undefined),
    first: false,
  };

  setup() {
    this.classList.add(...'flex min-w-[270px] flex-1 basis-0 flex-col rounded-xl bg-column transition-colors'.split(' '));
    const ctx = useBoardContext(this);
    const { drag } = ctx;
    const col = () => /** @type {import('@/domain/boards/types.js').Column} */ (this.props.column());
    const shown = computed(() => this.props.cards()?.flat ?? []);
    const count = computed(() => this.props.cards()?.count ?? 0);
    const id = () => col().id;

    this.addEventListener('dragover', (e) => drag.move(e, id()));
    this.addEventListener('dragleave', drag.leave);
    this.addEventListener('drop', (e) => (e.preventDefault(), ctx.drop(id(), shown())));
    effect(() => this.classList.toggle('bg-selected', drag.over()?.list === id()));

    return html`<div class="flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-semibold text-text">
        <span class="size-2 shrink-0 rounded-full" style=${() => ({ background: `var(--bar-${columnTone(col())})` })}></span>
        <span class="truncate">${() => col().name}</span>
        <span class=${() => `rounded-full px-1.5 text-xs font-medium ${overLimit(col(), count()) ? 'bg-danger-bg text-danger' : 'bg-neutral text-subtle'}`}>
          ${count}${() => (col().wip_max ? ` / ${col().wip_max}` : '')}
        </span>
      </div>
      <div class="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto px-1 pb-2">
        ${() => (this.props.cards()?.loose ?? []).map((c) => cardWithMarker(c, id(), shown(), ctx, true))}
        ${() => (this.props.cards()?.groups ?? []).map((g) => subtaskGroup(g, id(), shown(), ctx))}
        ${when(() => drag.markerAt(id(), shown(), null), dropMarker)}
        ${when(
          () => ctx.canEdit() && this.props.first(),
          () => html`<button type="button" class=${`${btn({ variant: 'subtle' })} mt-1 justify-start text-subtle`} @click=${() => this.emit('create')}>
            <ui-icon name="plus" size="16"></ui-icon> Create
          </button>`,
        )}
      </div>`;
  }
}
define('board-column', BoardColumn);

// @ts-check
// A timeline row: the frozen label and status columns, and the lane of dates.
// Stateless; project-timeline keys rows by id and hands each a getter, so a
// bar dragged to new dates updates in place.
import { computed, html, signal, when } from '@ostack/core/reactive/index.js';
import { longDay, parseDay } from '@/domain/projects/calendar.js';
import { barDays, defaultSpan, isDated, rowName } from '@/domain/projects/timelineRows.js';
import '@/presentation/issues/index.js';
import '../marks/plan-icon.js';
import '../marks/plan-status.js';
import { LEFT } from './context.js';

/** @typedef {import('@/domain/projects/timelineRows.js').Row} Row */

/** @param {() => Row} row @param {import('./context.js').TimelineContext} ctx */
function rowLabel(row, ctx) {
  const { items, toggle } = ctx.model;
  const r0 = row();
  const project = r0.kind === 'project';
  return html`<div class="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-surface group-hover:bg-hover" style=${{ width: `${LEFT}px` }}>
    <div class="flex min-w-0 flex-1 items-center gap-1.5 pr-2" style=${{ paddingLeft: `${8 + r0.depth * 20}px` }}>
      ${when(
        () => row().kids,
        () => html`<button
          type="button"
          class="btn btn-subtle btn-icon size-6 min-h-0 shrink-0 text-subtle"
          aria-expanded=${() => String(row().open)}
          aria-label=${() => `${row().open ? 'Collapse' : 'Expand'} ${rowName(row())}`}
          @click=${() => toggle(row())}
        >
          <ui-icon name=${() => (row().open ? 'chevron-down' : 'chevron-right')} size="16"></ui-icon>
        </button>`,
        () => html`<span class="w-6 shrink-0"></span>`,
      )}
      ${project
        ? html`<plan-icon icon=${() => row().project.icon} color=${() => row().project.color} size="20"></plan-icon>
            <button type="button" class="min-w-0 truncate text-left font-medium text-text hover:underline" @click=${() => ctx.openRow(row())}>${() => row().project.name}</button>
            ${when(
              () => !!row().loading,
              () => html`<span class="text-xs text-subtlest">Loading…</span>`,
              () => when(() => row().open && !items()[row().id]?.length, () => html`<span class="text-xs text-subtlest">No work items</span>`),
            )}`
        : html`<type-icon type=${() => row().item?.type ?? ''}></type-icon>
            <button type="button" class="flex min-w-0 items-center gap-2 text-left hover:underline" @click=${() => ctx.openRow(row())}>
              <span class=${() => `key shrink-0 text-subtle ${row().item?.status.category === 'done' ? 'line-through' : ''}`}>${() => row().item?.key}</span>
              <span class="truncate text-text">${() => row().item?.title}</span>
            </button>`}
    </div>
    <div class="flex w-[132px] shrink-0 items-center px-3">
      ${project
        ? html`<plan-status status=${() => row().project.status} class="max-w-full truncate"></plan-status>`
        : html`<status-pill
            name=${() => row().item?.status.name ?? ''}
            category=${() => row().item?.status.category ?? ''}
            .color=${computed(() => row().item?.status.color ?? null)}
            class="max-w-full truncate"
          ></status-pill>`}
    </div>
  </div>`;
}

/** @param {() => Row} row @param {import('./context.js').TimelineContext} ctx */
function bar(row, ctx) {
  const { x, px } = ctx.model;
  const { drag, down } = ctx.bars;
  const doneShare = () => {
    const p = row().project.progress;
    return p.total ? p.done / p.total : 0;
  };
  const days = () => barDays(row());
  return html`<div
    class=${() => `bar absolute top-2 h-6 overflow-hidden rounded-md shadow-raised ${ctx.editable() ? 'cursor-grab active:cursor-grabbing' : ''} ${drag()?.row.id === row().id ? 'ring-2 ring-focus' : ''}`}
    style=${() => ({
      left: `${x(days().start)}px`,
      width: `${Math.max(px(), (days().end - days().start + 1) * px())}px`,
      background: `color-mix(in srgb, ${row().project.color} 30%, var(--surface))`,
    })}
    title=${() => `${row().project.name}\n${longDay(days().start)} – ${longDay(days().end)}`}
    @pointerdown=${(/** @type {PointerEvent} */ e) => down(e, row(), 'move')}
  >
    <div class="absolute inset-y-0 left-0" style=${() => ({ width: `${doneShare() * 100}%`, background: row().project.color, opacity: '0.55' })}></div>
    <span class="relative block truncate px-2 text-xs font-medium leading-6 text-text">${() => row().project.name}</span>
    ${when(
      () => ctx.editable(),
      () => html`<span class="absolute inset-y-0 left-0 w-2 cursor-ew-resize" @pointerdown=${(/** @type {PointerEvent} */ e) => (e.stopPropagation(), down(e, row(), 'start'))}></span>
        <span class="absolute inset-y-0 right-0 w-2 cursor-ew-resize" @pointerdown=${(/** @type {PointerEvent} */ e) => (e.stopPropagation(), down(e, row(), 'end'))}></span>`,
    )}
  </div>`;
}

/** @param {() => Row} row @param {import('./context.js').TimelineContext} ctx */
function lane(row, ctx) {
  const { width, x, px, range } = ctx.model;
  const ghost = signal(/** @type {number | null} */ (null));
  const isProject = row().kind === 'project';
  const placeable = () => ctx.editable() && isProject && !isDated(row());
  const milestones = () => (isProject ? row().project.milestones.filter((m) => m.target_date) : []);
  /** @param {MouseEvent} e */
  function hover(e) {
    if (!placeable()) return ghost.set(null);
    const r = /** @type {HTMLElement} */ (e.currentTarget).getBoundingClientRect();
    ghost.set(range().start + Math.floor((e.clientX - r.left) / px()));
  }
  function place() {
    const start = ghost.peek();
    if (start === null) return;
    ghost.set(null);
    ctx.dates.save(row(), start, start + defaultSpan - 1);
  }
  return html`<div
    class=${() => `relative ${placeable() ? 'cursor-pointer' : ''}`}
    style=${() => ({ width: `${width()}px` })}
    @mousemove=${hover}
    @mouseleave=${() => ghost.set(null)}
    @click=${place}
  >
    ${when(
      () => isDated(row()),
      () => bar(row, ctx),
      () =>
        when(
          () => ghost() !== null,
          () => html`<div
            class="pointer-events-none absolute top-2 h-6 rounded-md border border-dashed border-border-bold bg-hover"
            style=${() => ({ left: `${x(/** @type {number} */ (ghost()))}px`, width: `${defaultSpan * px()}px` })}
          ></div>`,
        ),
    )}
    ${() =>
      milestones().map(
        (m) => html`<span
          class="absolute top-1/2 z-[6] -translate-x-1/2 -translate-y-1/2"
          style=${() => ({ left: `${x(/** @type {number} */ (parseDay(m.target_date))) + px() / 2}px`, color: row().project.color })}
          title=${`${m.name}\n${longDay(/** @type {number} */ (parseDay(m.target_date)))}`}
        >
          <ui-icon name="diamond" size="14" class="icon-halo"></ui-icon>
        </span>`,
      )}
  </div>`;
}

/** @param {() => Row} row @param {import('./context.js').TimelineContext} ctx */
export const timelineRow = (row, ctx) => html`<div class=${`group relative flex h-10 border-b border-border ${row().kind === 'project' ? 'bg-sunken/40' : ''}`}>
  ${rowLabel(row, ctx)}${lane(row, ctx)}
</div>`;

// @ts-check
// Stateless pieces of a board: cards, drop markers and sub-task groups.
// A card shows type and key with the assignee, then the title, then small
// outlined chips for the fields the board chose. A coding agent at work shows
// beside the assignee.
import { computed, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import { showsOnCard } from '@/domain/agents/index.js';
import { cardChips, defaultCardFields } from '@/domain/boards/cardChips.js';
import '@/presentation/issues/index.js';
import '@/presentation/agents/index.js';

/** @typedef {import('@/domain/issues/types.js').Card} Card */

/**
 * Moving a card without dragging: a keyboard, a switch or a single tap needs the
 * same power as a drag (WCAG 2.5.7).
 * @param {Card} card
 * @param {import('./context.js').BoardContext} ctx
 */
const moveMenu = (card, ctx) => html`<span class="-mr-1">
  <ui-popover
    align="end"
    .width=${200}
    .trigger=${() => html`<button type="button" class=${btn({ variant: 'subtle', icon: true, compact: true })} aria-label=${`Move ${card.key} to another column`}>
      <ui-icon name="ellipsis" size="16"></ui-icon>
    </button>`}
    .content=${(/** @type {() => void} */ close) =>
      ctx
        .columns()
        .filter((c) => c.id !== card.column_id)
        .map((c) => menuItem({ onClick: () => (close(), ctx.moveTo(card.key, c.id)) }, html`Move to ${c.name}`))}
  ></ui-popover>
</span>`;

export const dropMarker = () => html`<div class="h-0.5 rounded bg-brand"></div>`;

/** @param {Card} card @param {import('@/domain/boards/cardChips.js').Chip[]} chips */
const chipRow = (card, chips) => html`<div class="mt-2.5 flex flex-wrap items-center gap-1.5">
  ${chips.map((ch) => {
    if (ch.kind === 'priority')
      return html`<span class="chip"><priority-icon priority=${card.priority} size="12"></priority-icon>${card.priority}</span>`;
    if (ch.kind === 'parent') return html`<parent-chip .parent=${card.parent} class="max-w-full"></parent-chip>`;
    if (ch.kind === 'labels') return (ch.labels ?? []).map((l) => html`<span class="chip">${l}</span>`);
    return html`<span class="chip max-w-full truncate" title=${ch.title ?? ''}>${ch.text}</span>`;
  })}
</div>`;

/**
 * @param {Card} card
 * @param {{ showParent?: boolean }} options
 * @param {import('./context.js').BoardContext} ctx
 */
export function boardCard(card, { showParent = false }, ctx) {
  const { fields, custom } = ctx.cardProps();
  const chips = cardChips(card, fields ?? defaultCardFields, custom, showParent);
  const done = card.status.category === 'done';
  return html`<div
    class="group cursor-pointer rounded-lg border border-border bg-card px-3 pb-3 pt-2.5 transition hover:border-border-bold hover:bg-card-hover"
  >
    <div class="mb-1.5 flex items-center gap-1.5">
      <type-icon type=${card.type}></type-icon>
      <span class=${`key truncate text-subtlest ${done ? 'line-through' : ''}`}>${card.key}</span>
      <span class="ml-auto"></span>
      ${when(
        () => {
          const r = ctx.agentRun(card.key);
          return !!r && showsOnCard(r);
        },
        () => html`<agent-card-badge .run=${computed(() => ctx.agentRun(card.key))} class="mr-1"></agent-card-badge>`,
      )}
      <ui-avatar .person=${card.assignee} size="20"></ui-avatar>
      ${when(() => ctx.canEdit(), () => moveMenu(card, ctx))}
    </div>
    <div class="line-clamp-3 break-words text-compact leading-5">
      <a
        href=${issueHref(card.key)}
        class=${`row-link ${done ? 'text-subtle' : ''}`}
        >${card.title}</a
      >
    </div>
    ${chips.length ? chipRow(card, chips) : ''}
  </div>`;
}

/**
 * A card that can be dragged to another list and opened.
 * @param {Card} card
 * @param {string} list
 * @param {import('./context.js').BoardContext} ctx
 * @param {boolean} [showParent]
 */
export function draggableCard(card, list, ctx, showParent = false) {
  const { drag } = ctx;
  return html`<div
    data-row
    data-card=${card.key}
    .draggable=${() => ctx.canEdit()}
    class=${() => (drag.dragging() === card.key ? 'opacity-40' : '')}
    @dragstart=${(/** @type {DragEvent} */ e) => drag.start(e, card.key, list)}
    @dragend=${drag.end}
  >
    ${boardCard(card, { showParent }, ctx)}
  </div>`;
}

/** A card with the drop marker that may go before it. */
export const cardWithMarker = (/** @type {Card} */ c, /** @type {string} */ list, /** @type {Card[]} */ shown, /** @type {import('./context.js').BoardContext} */ ctx, showParent = false) =>
  html`${when(() => ctx.drag.markerAt(list, shown, c.key), dropMarker)}${draggableCard(c, list, ctx, showParent)}`;

/**
 * Sub-tasks gathered under their parent inside a column.
 * @param {import('@/domain/boards/columns.js').Group} group
 * @param {string} list
 * @param {Card[]} shown
 * @param {import('./context.js').BoardContext} ctx
 */
export const subtaskGroup = (group, list, shown, ctx) => html`<div class="rounded-lg bg-group p-1">
  <button
    type="button"
    class="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-xs hover:bg-hover"
    @click=${() => ctx.open(group.parent.key)}
  >
    <type-icon type=${group.type ?? 'Story'} size="14"></type-icon>
    <span class="key shrink-0 text-subtlest">${group.parent.key}</span>
    <span class="truncate text-text">${group.parent.title}</span>
  </button>
  <div class="flex flex-col gap-1">${group.cards.map((c) => cardWithMarker(c, list, shown, ctx))}</div>
</div>`;

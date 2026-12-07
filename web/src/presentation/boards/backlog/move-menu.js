// @ts-check
// Moving a backlog row without dragging: to another sprint or the backlog, or
// to the top or bottom of its own list. The keyboard's way to drag (WCAG 2.5.7).
import { html } from '@ostack/core/reactive/index.js';
import { announce, btn, menuItem } from '@ostack/ui/index.js';

/**
 * @param {import('@/domain/issues/types.js').Card} card
 * @param {string} current the id of the list the row is in
 * @param {import('./context.js').BacklogContext} ctx
 */
export function backlogMoveMenu(card, current, ctx) {
  const { plan } = ctx;
  /** @param {string} to @param {number} index @param {string} said */
  const go = (to, index, said) => {
    plan.move(card.key, current, to, index);
    announce(`${card.key} moved ${said}`);
  };
  return html`<div class="shrink-0">
    <ui-popover
      align="end"
      .width=${220}
      .trigger=${() => html`<button type="button" class=${btn({ variant: 'subtle', icon: true, compact: true })} aria-label=${`Move ${card.key}`}>
        <ui-icon name="ellipsis" size="16"></ui-icon>
      </button>`}
      .content=${(/** @type {() => void} */ close) => [
        menuItem({ onClick: () => (close(), go(current, 0, 'to the top')) }, html`Move to top`),
        menuItem({ onClick: () => (close(), go(current, plan.cardsOf(current).length, 'to the bottom')) }, html`Move to bottom`),
        ...plan
          .lists()
          .filter((l) => l.id !== current)
          .map((l) => {
            const name = l.sprint?.name ?? 'Backlog';
            return menuItem({ onClick: () => (close(), go(l.id, plan.cardsOf(l.id).length, `to ${name}`)) }, html`Move to ${name}`);
          }),
      ]}
    ></ui-popover>
  </div>`;
}

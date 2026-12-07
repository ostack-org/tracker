// @ts-check
// One document in the sidebar: a link that can be dragged.
import { html } from '@ostack/core/reactive/index.js';
import { announce } from '@ostack/ui/index.js';

/**
 * @param {import('@/domain/documents/types.js').DocSummary} doc
 * @param {import('./context.js').DocsContext} ctx
 */
export function docRow(doc, ctx) {
  const { drag, current, path } = ctx;
  const { item, over, start, enter, drop } = drag;
  // Alt and the arrow keys move a document within its group: the keyboard's way to drag.
  /** @param {KeyboardEvent} e */
  const reorder = async (e) => {
    if (!e.altKey || !ctx.model.canEdit() || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const moved = await ctx.model.shift({ kind: 'doc', id: doc.id }, e.key === 'ArrowUp' ? -1 : 1);
    if (!moved) return;
    announce(`${doc.title || 'Untitled'} moved ${e.key === 'ArrowUp' ? 'up' : 'down'}`);
    requestAnimationFrame(() => /** @type {HTMLElement | null} */ (document.querySelector(`[data-doc="${doc.id}"]`))?.focus());
  };
  return html`<a
    href=${`${path()}/${doc.id}`}
    data-doc=${doc.id}
    aria-describedby=${() => (ctx.model.canEdit() ? 'doc-reorder-hint' : null)}
    draggable="true"
    class=${() =>
      `doc-row ${current() === doc.id ? 'doc-active' : ''} ${over() === `doc:${doc.id}` ? 'doc-drop' : ''} ${item()?.id === doc.id ? 'opacity-40' : ''}`}
    @keydown=${(/** @type {KeyboardEvent} */ e) => reorder(e)}
    @dragstart=${(/** @type {DragEvent} */ e) => start(e, { kind: 'doc', id: doc.id })}
    @dragover=${(/** @type {DragEvent} */ e) => (e.stopPropagation(), enter(e, `doc:${doc.id}`))}
    @drop=${(/** @type {DragEvent} */ e) => (e.stopPropagation(), drop(e))}
  >
    <ui-icon name="file-text" size="15" class="shrink-0 text-subtle"></ui-icon
    ><span class=${doc.title ? 'truncate' : 'truncate text-subtlest'}>${doc.title || 'Untitled'}</span>
  </a>`;
}

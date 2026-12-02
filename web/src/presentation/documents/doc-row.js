// @ts-check
// One document in the sidebar: a link that can be dragged.
import { html } from '@/shared/reactive/index.js';

/**
 * @param {import('@/domain/documents/types.js').DocSummary} doc
 * @param {import('./context.js').DocsContext} ctx
 */
export function docRow(doc, ctx) {
  const { drag, current, path } = ctx;
  const { item, over, start, enter, drop } = drag;
  return html`<a
    href=${`${path()}/${doc.id}`}
    draggable="true"
    class=${() =>
      `doc-row ${current() === doc.id ? 'doc-active' : ''} ${over() === `doc:${doc.id}` ? 'doc-drop' : ''} ${item()?.id === doc.id ? 'opacity-40' : ''}`}
    @dragstart=${(/** @type {DragEvent} */ e) => start(e, { kind: 'doc', id: doc.id })}
    @dragover=${(/** @type {DragEvent} */ e) => (e.stopPropagation(), enter(e, `doc:${doc.id}`))}
    @drop=${(/** @type {DragEvent} */ e) => (e.stopPropagation(), drop(e))}
  >
    <ui-icon name="file-text" size="15" class="shrink-0 text-subtle"></ui-icon
    ><span class=${doc.title ? 'truncate' : 'truncate text-subtlest'}>${doc.title || 'Untitled'}</span>
  </a>`;
}

// @ts-check
// A group of documents under its header, a drop target for documents.
//   <doc-group-section .group=${g}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { useDocs } from './context.js';
import { docRow } from './doc-row.js';
import './doc-group-header.js';

class DocGroupSection extends Component {
  static props = { group: /** @type {import('@/domain/documents/types.js').DocGroup | null} */ (null) };

  setup() {
    this.classList.add('block');
    const ctx = useDocs(this);
    const { model, drag } = ctx;
    const { query, canEdit, collapsed } = model;
    const { over, enter, drop } = drag;
    const g = () => /** @type {import('@/domain/documents/types.js').DocGroup} */ (this.props.group());
    const docs = computed(() => model.inGroup(g().id));

    return html`<section
      class=${() => `mt-2 rounded-md ${over() === `end:${g().id}` ? 'bg-selected' : ''}`}
      @dragover=${(/** @type {DragEvent} */ e) => enter(e, `end:${g().id}`)}
      @drop=${drop}
    >
      <doc-group-header .group=${this.props.group} .count=${computed(() => docs().length)}></doc-group-header>
      ${when(
        () => !collapsed()[g().id],
        () => html`<div class="pb-1 pl-3">
          ${each(docs, (d) => d.id, (d) => docRow(d, ctx))}
          ${when(
            () => !docs().length,
            () => html`<p class="px-2 py-1 text-xs text-subtlest">
              ${() => (query() ? 'No matches' : canEdit() ? 'Drag documents here' : 'Empty')}
            </p>`,
          )}
        </div>`,
      )}
    </section>`;
  }
}
define('doc-group-section', DocGroupSection);

// @ts-check
// The documents of a space in groups, with a toolbar. Emits hide.
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { useDocs } from './context.js';
import { docRow } from './doc-row.js';
import './doc-group-section.js';
import './sidebar-toolbar.js';

class DocSidebar extends Component {
  setup() {
    this.classList.add(
      ...'flex w-72 shrink-0 flex-col border-r border-border bg-panel max-md:max-h-72 max-md:w-full max-md:border-r-0 max-md:border-b'.split(' '),
    );
    const ctx = useDocs(this);
    const { model, drag } = ctx;
    const { groups, inGroup, empty } = model;
    const { item, over, enter, drop, end } = drag;

    // Ungrouped documents first, then each group.
    return html`<sidebar-toolbar @hide=${() => this.emit('hide')}></sidebar-toolbar>
      <nav class="min-h-0 flex-1 overflow-y-auto px-2 pb-4 text-compact" aria-label="Documents" @dragend=${end}>
        <p id="doc-reorder-hint" class="sr-only">Press Alt with the up or down arrow to move this document. Use the document's Group menu to move it to another group.</p>
        <div
          class=${() => `min-h-2 rounded-md ${over() === 'end:none' ? 'bg-selected' : ''}`}
          @dragover=${(/** @type {DragEvent} */ e) => enter(e, 'end:none')}
          @drop=${drop}
        >
          ${each(() => inGroup(null), (d) => d.id, (d) => docRow(d, ctx))}
        </div>
        ${each(
          groups,
          (g) => g.id,
          (g) => html`<doc-group-section .group=${g}></doc-group-section>`,
        )}
        ${when(
          () => item()?.kind === 'group',
          () => html`<div
            class=${() => `h-6 rounded-md ${over() === 'group:end' ? 'drop-before' : ''}`}
            @dragover=${(/** @type {DragEvent} */ e) => enter(e, 'group:end')}
            @drop=${drop}
          ></div>`,
        )}
        ${when(() => empty() && !groups().length, () => html`<p class="px-2 py-3 text-subtlest">No documents yet.</p>`)}
      </nav>`;
  }
}
define('doc-sidebar', DocSidebar);

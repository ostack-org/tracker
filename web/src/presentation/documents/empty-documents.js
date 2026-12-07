// @ts-check
// A space with no documents yet. Emits new-doc and new-group.
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';

class EmptyDocuments extends Component {
  static props = { canEdit: false };

  setup() {
    this.classList.add('grid', 'h-full', 'place-items-center', 'p-6');
    return html`<div class="max-w-sm text-center">
      <ui-icon name="file-text" size="32" stroke="1.5" class="mx-auto mb-3 text-subtlest"></ui-icon>
      <h2 class="section-title mb-1">Write it down</h2>
      <p class="mb-4 text-sm text-subtle">Specs, plans and notes for this space, in markdown. Group them however you like.</p>
      ${when(
        this.props.canEdit,
        () => html`<div class="flex justify-center gap-2">
          <button type="button" class=${btn({ variant: 'primary' })} @click=${() => this.emit('new-doc')}>
            <ui-icon name="plus" size="16" stroke="2.5"></ui-icon> New document
          </button>
          <button type="button" class=${btn()} @click=${() => this.emit('new-group')}>
            <ui-icon name="folder-plus" size="16"></ui-icon> New group
          </button>
        </div>`,
      )}
    </div>`;
  }
}
define('empty-documents', EmptyDocuments);

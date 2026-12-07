// @ts-check
// A board's name and deleting it. Emits update (the new name) and remove.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';

class GeneralTab extends Component {
  static props = { value: '' };

  setup() {
    this.classList.add('block', 'space-y-6');
    return html`<ui-field label="Name"
        ><input class="input" maxlength="80" .value=${this.props.value} @input=${(/** @type {Event} */ e) => this.emit('update', /** @type {HTMLInputElement} */ (e.target).value)}
      /></ui-field>
      <div class="rounded-lg border border-danger/40 p-4">
        <h3 class="group-title">Delete this board</h3>
        <p class="mt-1 text-sm text-subtle">The board and its columns go away. Its work items and sprints stay in the space.</p>
        <button type="button" class=${`${btn({ variant: 'danger' })} mt-3`} @click=${() => this.emit('remove')}>
          <ui-icon name="trash2" size="16"></ui-icon> Delete board
        </button>
      </div>`;
  }
}
define('general-tab', GeneralTab);

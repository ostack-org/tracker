// @ts-check
// Board settings for space admins: name, columns (statuses and WIP limits),
// the fields cards show, and deleting the board.
//   <board-settings-dialog org="acme" .board=${board} @close=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import { useBoardSettings } from '@/application/boards/useBoardSettings.js';
import './general-tab.js';
import './columns-tab.js';
import './card-fields-tab.js';

class BoardSettingsDialog extends Component {
  static props = { org: '', board: /** @type {import('@/domain/boards/types.js').Board | null} */ (null) };

  setup() {
    const { org } = this.props;
    const board = () => /** @type {import('@/domain/boards/types.js').Board} */ (this.props.board.peek());
    const model = useBoardSettings(() => org(), board, {
      saved: () => this.emit('close'),
      removed: () => {
        navigate(`/${org.peek()}/spaces/${board().space}/list`, { replace: true });
        this.emit('close');
      },
    });
    async function remove() {
      if (await askToConfirm({ title: `Delete the board “${board().name}”?`, message: 'Work items stay in the space.', action: 'Delete board', danger: true }))
        model.remove();
    }
    const tabs = computed(() => [
      { key: 'general', label: 'General' },
      ...(model.columned() ? [{ key: 'columns', label: 'Columns' }] : []),
      { key: 'cards', label: 'Card fields' },
    ]);

    return html`<ui-modal title="Board settings" size="lg" @close=${() => this.emit('close')}>
      <ui-underline-tabs class="mb-4" .tabs=${tabs} .value=${model.tab} @update=${(/** @type {CustomEvent} */ e) => model.tab.set(e.detail)}></ui-underline-tabs>
      ${() => {
        const t = model.tab();
        if (t === 'general')
          return html`<general-tab .value=${model.name} @update=${(/** @type {CustomEvent<string>} */ e) => model.name.set(e.detail)} @remove=${remove}></general-tab>`;
        if (t === 'columns') return html`<columns-tab .model=${model}></columns-tab>`;
        return html`<card-fields-tab .fields=${model.cardFields} .options=${model.cardOptions}></card-fields-tab>`;
      }}
      ${when(model.error, () => html`<p class="mt-4 error-text" role="alert">${model.error}</p>`)}
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="button" class=${btn({ variant: 'primary' })} .disabled=${model.saving} @click=${() => model.save()}>
        ${() => (model.saving() ? 'Saving…' : 'Save')}
      </button>
    </ui-modal>`;
  }
}
define('board-settings-dialog', BoardSettingsDialog);
export { BoardSettingsDialog };

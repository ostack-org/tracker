// @ts-check
// The create dialog: space, work type, summary and the common fields.
//   <create-issue-dialog org="acme" space="PAY" .spaces=${…} board="…" sprint="…" @close=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn, autofocus } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useCreateWorkItem } from '@/application/boards/useCreateWorkItem.js';
import './placement-fields.js';
import './detail-fields.js';

class CreateIssueDialog extends Component {
  static props = {
    org: '',
    space: '',
    spaces: /** @type {string[] | undefined} */ (undefined),
    board: '',
    sprint: '',
  };

  setup() {
    const { org, space, spaces, board, sprint } = this.props;
    const model = useCreateWorkItem(
      () => org(),
      { space: space.peek(), spaces: spaces.peek(), board: board.peek() || undefined, sprint: sprint.peek() || undefined },
      (another) => {
        if (!another) this.emit('close');
      },
    );
    const { form, set, another, created, create } = model;

    return html`<ui-modal title="Create" size="lg" @close=${() => this.emit('close')}>
      <form id="create-issue" class="space-y-5" @submit=${(/** @type {Event} */ e) => (e.preventDefault(), create.mutate(undefined))}>
        <p class="text-sm text-subtle">Required fields are marked with an asterisk <span class="text-danger">*</span></p>
        ${when(
          created,
          () => html`<p class="rounded-md bg-done-bg px-3 py-2 text-sm text-[var(--done-text)]">Created ${() => created()?.key}: ${() => created()?.title}</p>`,
        )}
        <placement-fields .model=${model}></placement-fields>
        <div class="border-t border-border"></div>
        <ui-field label="Summary" required>
          <input
            class="input"
            required
            maxlength="255"
            .value=${() => form().title}
            @input=${(/** @type {Event} */ e) => set({ title: /** @type {HTMLInputElement} */ (e.target).value })}
            ref=${autofocus}
          />
        </ui-field>
        <ui-field label="Description" as="div">
          <ui-markdown-editor
            variant="field"
            .value=${computed(() => form().description)}
            .editable=${true}
            .placeholder=${'Add a description… Type **bold**, # heading, - list or [ ] task'}
            @update=${(/** @type {CustomEvent<string>} */ e) => set({ description: e.detail })}
          ></ui-markdown-editor>
        </ui-field>
        <detail-fields org=${org} .model=${model}></detail-fields>
        ${when(create.error, () => html`<p class="error-text" role="alert">${() => errorMessage(create.error())}</p>`)}
      </form>
      <label slot="footer" class="mr-auto flex items-center gap-2 text-sm text-text"
        ><input
          type="checkbox"
          class="size-4 accent-[var(--brand)]"
          .checked=${another}
          @change=${(/** @type {Event} */ e) => another.set(/** @type {HTMLInputElement} */ (e.target).checked)}
        />
        Create another</label
      >
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="submit" form="create-issue" class=${btn({ variant: 'primary' })} .disabled=${create.pending}>Create</button>
    </ui-modal>`;
  }
}
define('create-issue-dialog', CreateIssueDialog);
export { CreateIssueDialog };

// @ts-check
// Name a new space, pick its key and access, then open it. Emits close.
//   <create-space-dialog org="acme" @close=${…}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useCreateSpace } from '@/application/spaces/useCreateSpace.js';
import { autofocus, btn } from '@ostack/ui/index.js';

/** @param {(value: string) => void} fn */
const value = (fn) => (/** @type {Event} */ e) => fn(/** @type {HTMLInputElement} */ (e.target).value);

export class CreateSpaceDialog extends Component {
  static props = { org: '' };

  setup() {
    const org = this.props.org;
    const { form, setName, setKey, setAccess, create } = useCreateSpace(org, (space) => {
      this.emit('close');
      navigate(`/${org.peek()}/spaces/${space.key}`);
    });
    /** @param {SubmitEvent} e */
    const submit = (e) => (e.preventDefault(), create.mutate(undefined));

    return html`<ui-modal title="Create space" @close=${() => this.emit('close')}>
      <form id="new-space" class="space-y-4" @submit=${submit}>
        <ui-field label="Name" required
          ><input
            class="input"
            required
            maxlength="80"
            .value=${() => form().name}
            @input=${value(setName)}
            ref=${autofocus}
        /></ui-field>
        <ui-field label="Key" required>
          <input
            class="input uppercase"
            required
            pattern="[A-Za-z][A-Za-z0-9]{1,9}"
            maxlength="10"
            .value=${() => form().key}
            @input=${value(setKey)}
          />
          <span class="mt-1 block text-xs text-subtlest"
            >Prefixes work item keys, like ${() => form().key.toUpperCase() || 'KEY'}-1.</span
          >
        </ui-field>
        <ui-field label="Access">
          <select class="input" @change=${value(setAccess)}>
            <option value="open">Open: anyone in the organization can view and edit</option>
            <option value="limited">Limited: anyone can view, members edit</option>
            <option value="private">Private: only members</option>
          </select>
        </ui-field>
        ${when(create.error, () => html`<p class="error-text" role="alert">${() => errorMessage(create.error())}</p>`)}
      </form>
      <div slot="footer" class="contents">
        <button type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
        <button type="submit" form="new-space" class=${btn({ variant: 'primary' })} .disabled=${create.pending}>
          Create
        </button>
      </div>
    </ui-modal>`;
  }
}
define('create-space-dialog', CreateSpaceDialog);

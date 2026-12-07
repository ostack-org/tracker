// @ts-check
// Create a project or an initiative.
//   <plan-form-dialog org="acme" kind="project" initiative="…" @close=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { autofocus, btn } from '@ostack/ui/index.js';
import { useCreatePlan } from '@/application/projects/useCreatePlan.js';
import './marks/appearance-picker.js';
import './marks/plan-icon.js';
import './plan-form-details.js';

class PlanFormDialog extends Component {
  static props = { org: '', kind: /** @type {'project' | 'initiative'} */ ('project'), initiative: '' };

  setup() {
    const { org, kind, initiative } = this.props;
    const model = useCreatePlan(() => org(), kind.peek(), initiative.peek() || undefined, (path) => {
      navigate(path);
      this.emit('close');
    });
    const { isProject, form, set, error, busy, submit } = model;
    const blocked = computed(() => busy() || !form().name.trim());
    /** @param {string} key */
    const on = (key) => (/** @type {Event} */ e) => set({ [key]: /** @type {HTMLInputElement} */ (e.target).value });

    return html`<ui-modal title=${isProject ? 'New project' : 'New initiative'} @close=${() => this.emit('close')}>
      <form id="plan-form" class="space-y-4" @submit=${(/** @type {Event} */ e) => (e.preventDefault(), submit())}>
        <div class="flex items-end gap-2">
          <ui-popover
            .width=${236}
            .trigger=${() => html`<button type="button" class="btn btn-icon size-10 min-h-0" aria-label="Icon and colour">
              <plan-icon icon=${() => form().icon} color=${() => form().color} size="28"></plan-icon>
            </button>`}
          >
            <appearance-picker
              icon=${() => form().icon}
              color=${() => form().color}
              @icon=${(/** @type {CustomEvent<string>} */ e) => set({ icon: e.detail })}
              @color=${(/** @type {CustomEvent<string>} */ e) => set({ color: e.detail })}
            ></appearance-picker>
          </ui-popover>
          <ui-field label="Name" required class="flex-1">
            <input class="input" required maxlength="100" .value=${() => form().name} @input=${on('name')} ref=${autofocus} />
          </ui-field>
        </div>
        <ui-field label="Summary">
          <input class="input" maxlength="255" placeholder="One line on what this is for" .value=${() => form().summary} @input=${on('summary')} />
        </ui-field>
        <plan-form-details .model=${model}></plan-form-details>
        ${when(error, () => html`<p class="error-text" role="alert">${error}</p>`)}
      </form>
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="submit" form="plan-form" class=${btn({ variant: 'primary' })} .disabled=${blocked}>Create ${kind}</button>
    </ui-modal>`;
  }
}
define('plan-form-dialog', PlanFormDialog);

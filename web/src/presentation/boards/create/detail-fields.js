// @ts-check
// The optional fields the space's layout offers.
//   <detail-fields org="acme" .model=${createWorkItem}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import '@/presentation/issues/index.js';
import './assignee-field.js';

class DetailFields extends Component {
  static props = { org: '', model: /** @type {import('@/application/boards/useCreateWorkItem.js').CreateWorkItem | null} */ (null) };

  setup() {
    this.classList.add('grid', 'max-w-sm', 'gap-5');
    const { org } = this.props;
    const m = /** @type {import('@/application/boards/useCreateWorkItem.js').CreateWorkItem} */ (this.props.model.peek());
    const { form, set, config, shown, required, customFields, level, parentOptions } = m;
    const label = (/** @type {string} */ name, /** @type {string} */ key) => () => (required(key) ? `${name} *` : name);

    return html`<assignee-field org=${org} .model=${m}></assignee-field>
      ${when(
        () => level() < 0 || (shown('parent') && (level() === 0 || parentOptions().length > 0)),
        () => html`<ui-field .label=${computed(() => `Parent${level() < 0 ? ' *' : ''}`)}>
          <select
            class="input"
            .required=${() => level() < 0}
            @change=${(/** @type {Event} */ e) => set({ parent: /** @type {HTMLSelectElement} */ (e.target).value })}
          >
            <option value="" ?selected=${() => !form().parent}>None</option>
            ${each(
              parentOptions,
              (p) => p.key,
              (p) => html`<option value=${p.key} ?selected=${() => form().parent === p.key}>${p.key} ${p.title}</option>`,
            )}
          </select>
        </ui-field>`,
      )}
      ${when(
        () => shown('priority'),
        () => html`<ui-field label="Priority">
          <ui-icon-select .value=${computed(() => form().priority)} @update=${(/** @type {CustomEvent<string>} */ e) => set({ priority: e.detail })}>
            <priority-icon slot="icon" priority=${() => form().priority}></priority-icon>
            ${each(
              () => config.data()?.priorities ?? [],
              (p) => p.id,
              (p) => html`<option value=${p.name}>${p.name}</option>`,
            )}
          </ui-icon-select>
        </ui-field>`,
      )}
      ${when(
        () => shown('labels'),
        () => html`<ui-field .label=${label('Labels', 'labels')}>
          <input
            class="input"
            placeholder="Separate with spaces or commas"
            .required=${() => required('labels')}
            .value=${() => form().labels}
            @input=${(/** @type {Event} */ e) => set({ labels: /** @type {HTMLInputElement} */ (e.target).value })}
          />
        </ui-field>`,
      )}
      ${each(
        customFields,
        (cf) => cf.id,
        (cf) => html`<ui-field .label=${label(cf.name, cf.id)} help=${cf.description ?? ''} as="div">
          <field-editor
            .field=${cf}
            .value=${computed(() => form().fields[cf.id])}
            org=${org}
            variant="form"
            .editable=${true}
            @save=${(/** @type {CustomEvent} */ e) => set({ fields: { ...form.peek().fields, [cf.id]: e.detail } })}
          ></field-editor>
        </ui-field>`,
      )}`;
  }
}
define('detail-fields', DetailFields);

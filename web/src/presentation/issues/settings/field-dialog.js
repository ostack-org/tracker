// @ts-check
// Create or edit a custom field. Give it .draft; it emits close when done.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';
import { addOption } from '@/domain/issues/fieldDraft.js';
import { fieldTypeNames, isChoice } from '@/domain/issues/fields.js';
import { customScaleError, optionsForScale, scaleOf } from '@/domain/issues/scales.js';
import { useSettings } from './context.js';
import './choice-options-editor.js';
import './scale-editor.js';

class FieldDialog extends Component {
  static props = { draft: /** @type {import('@/domain/issues/fieldDraft.js').FieldDraft | null} */ (null) };

  setup() {
    const settings = useSettings(this);
    settings.error.set('');
    const draft = /** @type {import('@/domain/issues/fieldDraft.js').FieldDraft} */ (this.props.draft.peek());
    const existing = !!draft.id;
    const name = signal(draft.name);
    const type = signal(draft.type);
    const description = signal(draft.description);
    const options = signal(draft.options);
    const issueTypes = signal(draft.issue_types);
    /** @param {string} id @param {boolean} on */
    const toggleType = (id, on) =>
      issueTypes.set(on ? [...issueTypes.peek(), id] : issueTypes.peek().filter((t) => t !== id));
    const typesError = computed(() => (issueTypes().length ? '' : 'Pick at least one work item type.'));
    const pending = signal('');
    const scale = signal(scaleOf(draft.options));
    const choice = computed(() => isChoice(type()));
    const scaleError = computed(() =>
      type() === 'number' && scale() === 'custom' ? customScaleError(options()) : '',
    );
    const takeOption = () => {
      const list = options.peek();
      addOption({ ...draft, options: list }, pending.peek());
      pending.set('');
      options.set([...list]);
    };
    /** @type {HTMLElement & { close: () => Promise<void> }} */
    let modal;
    /** @param {SubmitEvent} e */
    const save = async (e) => {
      e.preventDefault();
      if (scaleError() || typesError()) return;
      if (choice()) takeOption();
      const ok = await settings.saveField({
        ...(draft.id ? { id: draft.id } : {}),
        name: name.peek(),
        type: type.peek(),
        description: description.peek(),
        options: options.peek(),
        issue_types: issueTypes.peek(),
      });
      if (ok) modal.close();
    };

    return html`<ui-modal
      title=${existing ? 'Edit field' : 'Add field'}
      ref=${(/** @type {any} */ el) => (modal = el)}
      @close=${() => this.emit('close')}
    >
      <form id="field-form" class="space-y-4" @submit=${save}>
        <ui-field label="Name"
          ><input
            class="input"
            maxlength="60"
            placeholder="e.g. Story points"
            .value=${name}
            @input=${typed(name)}
            ref=${autofocus}
        /></ui-field>
        <ui-field label="Type">
          <select class="input" .disabled=${existing} @change=${typed(type)}>
            ${Object.entries(fieldTypeNames).map(
              ([v, l]) => html`<option value=${v} ?selected=${() => type() === v}>${l}</option>`,
            )}
          </select>
          ${existing ? html`<span class="mt-1 block text-xs text-subtlest">The type can’t change once a field exists.</span>` : null}
        </ui-field>
        <ui-field label="Description"
          ><input
            class="input"
            maxlength="200"
            placeholder="Optional help text"
            .value=${description}
            @input=${typed(description)}
        /></ui-field>
        ${when(
          choice,
          () => html`<choice-options-editor
            .options=${options}
            .existing=${existing}
            .pending=${pending}
            @pending=${(/** @type {CustomEvent} */ e) => pending.set(e.detail)}
            @update=${(/** @type {CustomEvent} */ e) => options.set(e.detail)}
            @add=${takeOption}
          ></choice-options-editor>`,
        )}
        ${when(
          () => type() === 'number',
          () => html`<scale-editor
            .scale=${scale}
            .options=${options}
            .existing=${existing}
            .error=${scaleError}
            @pick=${(/** @type {CustomEvent} */ e) => {
              scale.set(e.detail);
              options.set(optionsForScale(e.detail, options.peek()));
            }}
            @update=${(/** @type {CustomEvent} */ e) => options.set(e.detail)}
          ></scale-editor>`,
        )}
        <fieldset aria-describedby="field-types-help">
          <legend class="field-label">Applies to</legend>
          <div class="grid grid-cols-2 gap-1">
            ${each(
              settings.types,
              (t) => t.id,
              (t) => html`<label class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm text-text hover:bg-hover">
                <input
                  type="checkbox"
                  .checked=${computed(() => issueTypes().includes(t.id))}
                  @change=${(/** @type {Event} */ e) => toggleType(t.id, /** @type {HTMLInputElement} */ (e.target).checked)}
                />
                <span class="truncate">${t.name}</span>
              </label>`,
            )}
          </div>
          <span id="field-types-help" class="mt-1 block text-xs text-subtle">Work items of other types don’t show the field.</span>
          ${when(typesError, () => html`<span class="mt-1 block text-xs text-danger" role="alert">${typesError}</span>`)}
        </fieldset>
        ${when(settings.error, () => html`<p class="error-text" role="alert">${settings.error}</p>`)}
      </form>
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button
        slot="footer"
        type="submit"
        form="field-form"
        class=${btn({ variant: 'primary' })}
        .disabled=${() => !name().trim()}
      >
        ${existing ? 'Save' : 'Add field'}
      </button>
    </ui-modal>`;
  }
}
define('field-dialog', FieldDialog);

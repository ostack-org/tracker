// @ts-check
// Creates a sprint, starts one, or edits its name, goal and dates.
//   <sprint-dialog .model=${sprintForm} .included=${12}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';

const titles = { create: 'Create sprint', start: 'Start sprint', edit: 'Edit sprint' };
const actions = { create: 'Create', start: 'Start', edit: 'Update' };

class SprintDialog extends Component {
  static props = {
    model: /** @type {ReturnType<typeof import('@/application/boards/useSprintForm.js').useSprintForm> | null} */ (null),
    included: 0,
  };

  setup() {
    const m = /** @type {NonNullable<ReturnType<typeof this.props.model.peek>>} */ (this.props.model.peek());
    // Kept while the dialog closes.
    const mode = m.mode.peek() ?? 'create';
    const name = m.sprint.peek()?.name;
    /** @param {Partial<{ name: string, goal: string, start: string, end: string }>} changes */
    const set = (changes) => m.form.set({ ...m.form.peek(), ...changes });
    /** @param {'name' | 'goal' | 'start' | 'end'} k */
    const on = (k) => (/** @type {Event} */ e) => set({ [k]: /** @type {HTMLInputElement} */ (e.target).value });

    return html`<ui-modal title=${mode === 'edit' ? `Edit sprint: ${name}` : titles[mode]} size="sm" @close=${() => m.close()}>
      <form id="sprint-form" class="space-y-4" @submit=${(/** @type {Event} */ e) => (e.preventDefault(), m.save.mutate(undefined))}>
        ${mode === 'start' ? html`<p class="text-text"><b>${this.props.included}</b> work items will be included in this sprint.</p>` : ''}
        <ui-field label="Sprint name" .required=${mode !== 'create'} help=${mode === 'create' ? 'Leave empty to number it after the last sprint.' : ''}
          ><input class="input" ?required=${mode !== 'create'} .value=${() => m.form().name} @input=${on('name')}
        /></ui-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-field label="Start date" required
            ><input type="date" class="input" required .value=${() => m.form().start} @input=${on('start')}
          /></ui-field>
          <ui-field label="End date" required
            ><input type="date" class="input" required min=${() => m.form().start} .value=${() => m.form().end} @input=${on('end')}
          /></ui-field>
        </div>
        <ui-field label="Sprint goal">
          <textarea rows="3" class="input" .value=${() => m.form().goal} @input=${on('goal')}></textarea>
        </ui-field>
        ${when(m.save.error, () => html`<p class="error-text" role="alert">${() => errorMessage(m.save.error())}</p>`)}
      </form>
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="submit" form="sprint-form" class=${btn({ variant: 'primary' })} .disabled=${m.save.pending}>${actions[mode]}</button>
    </ui-modal>`;
  }
}
define('sprint-dialog', SprintDialog);

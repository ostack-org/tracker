// @ts-check
// Starts a sprint, or edits its name and goal.
//   <sprint-dialog .model=${sprintForm} .included=${12}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';

class SprintDialog extends Component {
  static props = {
    model: /** @type {ReturnType<typeof import('@/application/boards/useSprintForm.js').useSprintForm> | null} */ (null),
    included: 0,
  };

  setup() {
    const m = /** @type {NonNullable<ReturnType<typeof this.props.model.peek>>} */ (this.props.model.peek());
    const name = m.sprint.peek()?.name; // kept while the dialog closes
    const edit = m.editing.peek();
    /** @param {Partial<{ name: string, goal: string, weeks: number }>} changes */
    const set = (changes) => m.form.set({ ...m.form.peek(), ...changes });

    return html`<ui-modal title=${edit ? `Edit sprint: ${name}` : 'Start sprint'} size="sm" @close=${() => m.close()}>
      <form id="start-sprint" class="space-y-4" @submit=${(/** @type {Event} */ e) => (e.preventDefault(), m.save.mutate(undefined))}>
        ${when(() => !edit, () => html`<p class="text-text"><b>${this.props.included}</b> work items will be included in this sprint.</p>`)}
        <ui-field label="Sprint name" required
          ><input class="input" required .value=${() => m.form().name} @input=${(/** @type {Event} */ e) => set({ name: /** @type {HTMLInputElement} */ (e.target).value })}
        /></ui-field>
        ${when(
          () => !edit,
          () => html`<ui-field label="Duration">
            <select class="input" @change=${(/** @type {Event} */ e) => set({ weeks: Number(/** @type {HTMLSelectElement} */ (e.target).value) })}>
              ${[1, 2, 3, 4].map((w) => html`<option value=${w} ?selected=${() => m.form().weeks === w}>${w} week${w > 1 ? 's' : ''}</option>`)}
            </select>
          </ui-field>`,
        )}
        <ui-field label="Sprint goal">
          <textarea rows="3" class="input" .value=${() => m.form().goal} @input=${(/** @type {Event} */ e) => set({ goal: /** @type {HTMLTextAreaElement} */ (e.target).value })}></textarea>
        </ui-field>
        ${when(m.save.error, () => html`<p class="error-text" role="alert">${() => errorMessage(m.save.error())}</p>`)}
      </form>
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="submit" form="start-sprint" class=${btn({ variant: 'primary' })} .disabled=${m.save.pending}>${edit ? 'Update' : 'Start'}</button>
    </ui-modal>`;
  }
}
define('sprint-dialog', SprintDialog);

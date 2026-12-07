// @ts-check
// The status, people, priority and dates of the create form.
//   <plan-form-details .model=${createPlan}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { initiativeStatuses, priorities, projectStatuses } from '@/domain/projects/plan.js';

class PlanFormDetails extends Component {
  static props = { model: /** @type {ReturnType<typeof import('@/application/projects/useCreatePlan.js').useCreatePlan> | null} */ (null) };

  setup() {
    this.classList.add('grid', 'grid-cols-2', 'gap-4', 'max-sm:grid-cols-1');
    const { isProject, form, set, members, initiatives } = /** @type {NonNullable<ReturnType<typeof this.props.model.peek>>} */ (this.props.model.peek());
    /** @param {string} key @param {boolean} [number] */
    const on = (key, number) => (/** @type {Event} */ e) => {
      const v = /** @type {HTMLInputElement} */ (e.target).value;
      set({ [key]: number ? Number(v) : v });
    };
    const date = (/** @type {'start_date' | 'target_date'} */ k) =>
      html`<input type="date" class="input" .value=${() => form()[k]} @input=${on(k)} />`;

    return html`<ui-field label="Status">
        <select class="input" @change=${on('status')}>
          ${(isProject ? projectStatuses : initiativeStatuses).map((s) => html`<option value=${s.k} ?selected=${() => form().status === s.k}>${s.label}</option>`)}
        </select>
      </ui-field>
      <ui-field label=${isProject ? 'Lead' : 'Owner'}>
        <select class="input" @change=${on('person')}>
          <option value="" ?selected=${() => !form().person}>Nobody</option>
          ${each(() => members.data() ?? [], (m) => m.id, (m) => html`<option value=${m.id} ?selected=${() => form().person === m.id}>${m.display_name}</option>`)}
        </select>
      </ui-field>
      ${isProject
        ? html`<ui-field label="Priority">
              <select class="input" @change=${on('priority', true)}>
                ${priorities.map((p) => html`<option value=${p.v} ?selected=${() => form().priority === p.v}>${p.label}</option>`)}
              </select>
            </ui-field>
            <ui-field label="Initiative">
              <select class="input" @change=${on('initiative')}>
                <option value="" ?selected=${() => !form().initiative}>None</option>
                ${each(() => initiatives.data() ?? [], (n) => n.id, (n) => html`<option value=${n.id} ?selected=${() => form().initiative === n.id}>${n.name}</option>`)}
              </select>
            </ui-field>
            <ui-field label="Start date">${date('start_date')}</ui-field>`
        : ''}
      <ui-field label="Target date">${date('target_date')}</ui-field>`;
  }
}
define('plan-form-details', PlanFormDetails);

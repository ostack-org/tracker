// @ts-check
// A project's priority. Emits change with the number.
//   <plan-priority-property .value=${2} ?editable=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { priorities, priorityName } from '@/domain/projects/plan.js';
import '@/presentation/issues/index.js';

class PriorityProperty extends Component {
  static props = { value: 0, editable: false };

  setup() {
    this.classList.add('contents');
    const { value, editable } = this.props;
    const label = computed(() => (value() ? priorities.find((x) => x.v === value())?.label : 'None'));
    return html`<ui-property label="Priority">
      ${when(
        editable,
        () => html`<ui-popover
          .width=${180}
          .trigger=${() => html`<button type="button" class="field-button">
            <priority-icon priority=${() => priorityName(value())}></priority-icon><span class=${() => (value() ? '' : 'text-subtle')}>${label}</span>
          </button>`}
          .content=${(/** @type {() => void} */ close) =>
            priorities.map((x) =>
              menuItem(
                { selected: () => value() === x.v, onClick: () => (close(), this.emit('change', x.v)) },
                html`<priority-icon priority=${priorityName(x.v)}></priority-icon><span class=${x.v ? '' : 'pl-5'}>${x.v ? x.label : 'None'}</span>`,
              ),
            )}
        ></ui-popover>`,
        () => html`<div class="flex items-center gap-2 py-1.5"><priority-icon priority=${() => priorityName(value())}></priority-icon>${label}</div>`,
      )}
    </ui-property>`;
  }
}
define('plan-priority-property', PriorityProperty);

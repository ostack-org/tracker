// @ts-check
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import '../../marks/priority-icon.js';
import { useProperty } from './useProperty.js';

class PriorityProperty extends Component {
  setup() {
    this.classList.add('contents');
    const { work, issue, canEdit, update } = useProperty(this);
    const current = () => issue().priority;
    const name = computed(() => current()?.name ?? null);

    /** @param {() => void} close */
    const content = (close) =>
      html`${each(
        () => work.config.data()?.priorities ?? [],
        (p) => p.id,
        (p) =>
          menuItem(
            { selected: () => current()?.id === p.id, onClick: () => (close(), update({ priority: p.name })) },
            html`<priority-icon .priority=${p.name}></priority-icon> ${p.name}`,
          ),
      )}`;

    return html`<ui-property label="Priority">
      ${when(
        canEdit,
        () => html`<ui-popover
          width="200"
          .trigger=${() => html`<button type="button" class="field-button">
            <priority-icon .priority=${name}></priority-icon>${() => current()?.name ?? 'None'}
          </button>`}
          .content=${content}
        ></ui-popover>`,
        () => html`<div class="flex items-center gap-2 py-1.5">
          <priority-icon .priority=${name}></priority-icon>${() => current()?.name ?? 'None'}
        </div>`,
      )}
    </ui-property>`;
  }
}
define('priority-property', PriorityProperty);

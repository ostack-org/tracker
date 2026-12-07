// @ts-check
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import '../../marks/type-icon.js';
import { useProperty } from './useProperty.js';

class TypeProperty extends Component {
  setup() {
    this.classList.add('contents');
    const { work, issue, canEdit, update } = useProperty(this);
    // An item keeps its level in the hierarchy, so only types of that level fit.
    const types = computed(
      () => work.config.data()?.issue_types.filter((t) => t.hierarchy_level === issue().type.hierarchy_level) ?? [],
    );

    /** @param {() => void} close */
    const content = (close) =>
      html`${each(
        types,
        (t) => t.id,
        (t) =>
          menuItem(
            { selected: () => issue().type.id === t.id, onClick: () => (close(), update({ type: t.name })) },
            html`<type-icon type=${t.name}></type-icon> ${t.name}`,
          ),
      )}`;

    return html`<ui-property label="Work type">
      ${when(
        canEdit,
        () => html`<ui-popover
          width="200"
          .trigger=${() => html`<button type="button" class="field-button">
            <type-icon type=${() => issue().type.name}></type-icon>${() => issue().type.name}
          </button>`}
          .content=${content}
        ></ui-popover>`,
        () => html`<div class="flex items-center gap-2 py-1.5">
          <type-icon type=${() => issue().type.name}></type-icon>${() => issue().type.name}
        </div>`,
      )}
    </ui-property>`;
  }
}
define('type-property', TypeProperty);

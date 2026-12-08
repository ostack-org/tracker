// @ts-check
// The item's properties: the fixed ones, who else works on it and the planning
// another context adds, then the ones the space's layout orders.
import { Component, computed, define, each, html } from '@ostack/core/reactive/index.js';
import { useLayout } from '@/application/issues/index.js';
import { visibleDetails } from '@/domain/issues/fields.js';
import '../fields/field-editor.js';
import { useDialog } from './context.js';
import './details/assignee-property.js';
import './details/labels-property.js';
import './details/parent-property.js';
import './details/priority-property.js';
import './details/reporter-property.js';
import './details/type-property.js';

/** Properties every item has, by the layout's key for them. */
const builtIn = {
  parent: () => html`<parent-property></parent-property>`,
  labels: () => html`<labels-property></labels-property>`,
  priority: () => html`<priority-property></priority-property>`,
  reporter: () => html`<reporter-property></reporter-property>`,
};

class IssueDetails extends Component {
  setup() {
    this.classList.add('block');
    const dialog = useDialog(this);
    const { work } = dialog;
    const layout = useLayout(work.org, () => work.item()?.space ?? '');
    const details = computed(() => visibleDetails(layout.data(), work.item()?.type.id));
    const issue = () => /** @type {import('@/domain/issues/types.js').Issue} */ (work.item());
    /** @param {Record<string, unknown>} changes */
    const update = (changes) => work.update.mutate(changes);
    // Where the planning slot's content goes it is rebuilt with the item.
    const planning = () =>
      dialog.planning()?.({ issue: issue(), canEdit: work.canEdit(), update }) ?? null;

    return html`<ui-property-list layout="stacked">
      <assignee-property></assignee-property>
      ${() => dialog.agent()?.({ issueKey: issue().key }) ?? null}
      <type-property></type-property>
      ${planning}
      ${each(
        details,
        (d) => d.key,
        (d) => {
          const make = /** @type {Record<string, () => unknown>} */ (builtIn)[d.key];
          if (make) return make();
          const field = d.field;
          if (!field) return null;
          return html`<ui-property label=${field.name} help=${field.description ?? ''}>
            <field-editor
              .field=${field}
              .value=${computed(() => issue().fields[field.id])}
              org=${work.org()}
              .editable=${computed(() => work.canEdit())}
              @save=${(/** @type {CustomEvent} */ e) => update({ fields: { [field.id]: e.detail } })}
            ></field-editor>
          </ui-property>`;
        },
      )}
    </ui-property-list>`;
  }
}
define('issue-details', IssueDetails);

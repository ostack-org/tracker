// @ts-check
// A project's properties in the details column.
//   <project-details org="acme" .project=${p} .editor=${e} ?can-write=${…}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import '../record/date-property.js';
import '../record/icon-property.js';
import '../record/person-property.js';
import '../record/summary-property.js';
import './initiatives-property.js';
import './members-property.js';
import './plan-priority-property.js';

class ProjectDetails extends Component {
  static props = {
    org: '',
    project: /** @type {import('@/domain/projects/types.js').Project | null} */ (null),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
  };

  setup() {
    this.classList.add('block');
    const { org, project, editor, canWrite } = this.props;
    const e = /** @type {NonNullable<ReturnType<typeof editor.peek>>} */ (editor.peek());
    const p = () => /** @type {import('@/domain/projects/types.js').Project} */ (project());
    /** @param {string} key */
    const saves = (key) => (/** @type {CustomEvent} */ ev) => e.save({ [key]: ev.detail });

    return html`<ui-property-list>
      <person-property label="Lead" org=${org} .person=${computed(() => p().lead)} .editable=${canWrite} @pick=${saves('lead_id')}></person-property>
      <members-property org=${org} .project=${project} .editor=${e} .editable=${canWrite}></members-property>
      <plan-priority-property .value=${computed(() => p().priority)} .editable=${canWrite} @change=${saves('priority')}></plan-priority-property>
      <date-property label="Start date" .value=${computed(() => p().start_date)} .editable=${canWrite} @change=${saves('start_date')}></date-property>
      <date-property label="Target date" .value=${computed(() => p().target_date)} .editable=${canWrite} @change=${saves('target_date')}></date-property>
      <initiatives-property org=${org} .project=${project} .editor=${e} .editable=${canWrite}></initiatives-property>
      <ui-property label="Spaces" value-class="flex flex-wrap gap-1 py-1.5">
        ${each(() => p().spaces ?? [], (s) => s.key, (s) => html`<a href=${`/${org.peek()}/spaces/${s.key}`} class="chip hover:bg-hover">${s.name}</a>`)}
        ${when(() => !p().spaces?.length, () => html`<span class="text-subtle">None yet</span>`)}
      </ui-property>
      <summary-property .editor=${e} .editable=${canWrite}></summary-property>
      <icon-property icon=${() => p().icon} color=${() => p().color} .editable=${canWrite} @change=${(/** @type {CustomEvent} */ ev) => e.save(ev.detail)}></icon-property>
    </ui-property-list>`;
  }
}
define('project-details', ProjectDetails);

// @ts-check
// The work item's project and milestone, shown in its details through the
// issue dialog's planning slot.
//   <issue-planning-fields org="acme" .issue=${i} ?can-edit=${…} .update=${fn}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { useProjects } from '@/application/projects/queries.js';
import './milestone-field.js';
import './project-field.js';

class IssuePlanningFields extends Component {
  static props = {
    org: '',
    issue: /** @type {import('@/domain/issues/types.js').Issue | null} */ (null),
    canEdit: false,
    update: /** @type {(changes: Record<string, unknown>) => void} */ (() => {}),
  };

  setup() {
    this.classList.add('contents');
    const { org, issue, canEdit, update } = this.props;
    const projects = useProjects(org);
    const milestones = computed(() => projects.data()?.find((p) => p.id === issue()?.project?.id)?.milestones ?? []);
    return html`<project-field
        org=${org}
        .issue=${issue}
        .editable=${canEdit}
        .projects=${projects.data}
        @change=${(/** @type {CustomEvent} */ e) => update.peek()({ project: e.detail })}
      ></project-field>
      ${when(
        () => !!issue()?.project,
        () => html`<milestone-field
          .issue=${issue}
          .editable=${canEdit}
          .milestones=${milestones}
          @change=${(/** @type {CustomEvent} */ e) => update.peek()({ milestone: e.detail })}
        ></milestone-field>`,
      )}`;
  }
}
define('issue-planning-fields', IssuePlanningFields);
export { IssuePlanningFields };

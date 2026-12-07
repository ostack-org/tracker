// @ts-check
// The work item's project, in its details. Emits change with a project id or null.
//   <project-field org="acme" .issue=${i} ?editable=${…} .projects=${list}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { isFinished } from '@/domain/projects/plan.js';
import '../marks/plan-icon.js';

class ProjectField extends Component {
  static props = {
    org: '',
    issue: /** @type {import('@/domain/issues/types.js').Issue | null} */ (null),
    editable: false,
    projects: /** @type {import('@/domain/projects/types.js').Project[] | undefined} */ (undefined),
  };

  setup() {
    this.classList.add('contents');
    const { org, issue, editable, projects } = this.props;
    const current = () => issue()?.project;
    const choices = computed(() => projects()?.filter((p) => !isFinished(p.status) || p.id === current()?.id) ?? []);
    const none = html`<span class="text-subtle">None</span>`;
    const shown = () => {
      const p = current();
      return p ? html`<plan-icon icon=${p.icon} color=${p.color} size="18"></plan-icon>${p.name}` : none;
    };

    return html`<ui-property label="Project">
      ${when(
        editable,
        () => html`<ui-popover
          .width=${280}
          .trigger=${() => html`<button type="button" class="field-button">${shown}</button>`}
          .content=${(/** @type {() => void} */ close) => html`${menuItem({ selected: () => !current(), onClick: () => (close(), this.emit('change', null)) }, 'None')}${each(
              choices,
              (p) => p.id,
              (p) =>
                menuItem(
                  { selected: () => current()?.id === p.id, check: true, onClick: () => (close(), this.emit('change', p.id)) },
                  html`<plan-icon icon=${p.icon} color=${p.color} size="18"></plan-icon><span class="flex-1 truncate">${p.name}</span>`,
                ),
            )}${when(() => !projects()?.length, () => html`<p class="px-3 py-2 text-subtlest">No projects yet</p>`)}`}
        ></ui-popover>`,
        () => html`<div class="flex items-center gap-2 py-1.5">
          ${() => {
            const p = current();
            return p ? html`<plan-icon icon=${p.icon} color=${p.color} size="18"></plan-icon><a href=${`/${org.peek()}/projects/${p.id}`} class="link">${p.name}</a>` : none;
          }}
        </div>`,
      )}
    </ui-property>`;
  }
}
define('project-field', ProjectField);

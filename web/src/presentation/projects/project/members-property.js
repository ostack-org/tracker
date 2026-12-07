// @ts-check
// The people on a project, edited as a checklist.
//   <members-property org="acme" .project=${p} .editor=${e} ?editable=${…}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { useMembers } from '@/application/identity/index.js';
import { toggled } from '@/domain/projects/plan.js';

class MembersProperty extends Component {
  static props = {
    org: '',
    project: /** @type {import('@/domain/projects/types.js').Project | null} */ (null),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    editable: false,
  };

  setup() {
    this.classList.add('contents');
    const { org, project, editable } = this.props;
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const members = useMembers(org);
    const current = () => project()?.members ?? [];
    const isMember = (/** @type {string} */ id) => current().some((m) => m.id === id);
    const toggle = (/** @type {string} */ id) => editor.save({ member_ids: toggled(current().map((m) => m.id), id) });

    return html`<ui-property label="Members">
      ${when(
        editable,
        () => html`<ui-popover
          .width=${240}
          .trigger=${() => html`<button type="button" class="field-button" aria-label="Members">
            ${when(
              () => current().length > 0,
              () => html`<span class="flex -space-x-1.5">${() => current().slice(0, 8).map((m) => html`<ui-avatar .person=${m} size="24" class="ring-2 ring-[var(--surface)]"></ui-avatar>`)}</span>`,
              () => html`<span class="text-subtle">None</span>`,
            )}
          </button>`}
          .content=${() => each(
            () => members.data() ?? [],
            (m) => m.id,
            (m) =>
              menuItem(
                { selected: () => isMember(m.id), check: true, onClick: () => toggle(m.id) },
                html`<ui-avatar .person=${m} size="20"></ui-avatar><span class="flex-1 truncate">${m.display_name}</span>`,
              ),
          )}
        ></ui-popover>`,
        () => html`<div class="flex -space-x-1.5 py-1.5">${() => current().map((m) => html`<ui-avatar .person=${m} size="24"></ui-avatar>`)}</div>`,
      )}
    </ui-property>`;
  }
}
define('members-property', MembersProperty);

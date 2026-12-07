// @ts-check
// The project's work items on a timeline, and adding one by key.
//   <items-tab org="acme" .project=${p} .editor=${e} ?can-write=${…}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { useAddWorkItem } from '@/application/projects/useAddWorkItem.js';
import '../timeline/project-timeline.js';

class ItemsTab extends Component {
  static props = {
    org: '',
    project: /** @type {import('@/domain/projects/types.js').Project | null} */ (null),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
  };

  setup() {
    this.classList.add('flex', 'min-h-0', 'flex-1', 'flex-col');
    const { org, project, canWrite } = this.props;
    const { key, add } = useAddWorkItem(/** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek()));
    const projects = computed(() => (project() ? [/** @type {any} */ (project())] : []));
    const openIds = computed(() => (project() ? [/** @type {any} */ (project()).id] : []));

    return html`${when(
        canWrite,
        () => html`<form class="mb-3 flex flex-wrap gap-2" @submit=${(/** @type {Event} */ e) => (e.preventDefault(), add())}>
          <input
            class="input w-56"
            placeholder="Add work item by key, e.g. PAY-12"
            aria-label="Work item key"
            .value=${key}
            @input=${(/** @type {Event} */ e) => key.set(/** @type {HTMLInputElement} */ (e.target).value)}
          />
          <button type="submit" class=${btn()} .disabled=${() => !key().trim()}><ui-icon name="plus" size="14"></ui-icon> Add</button>
          <span class="self-center text-xs text-subtlest">Child work items come along. You can also set the project from any work item.</span>
        </form>`,
      )}
      <project-timeline org=${org} .projects=${projects} .open=${openIds} .editable=${canWrite} class="min-h-[420px] flex-1"></project-timeline>`;
  }
}
define('items-tab', ItemsTab);

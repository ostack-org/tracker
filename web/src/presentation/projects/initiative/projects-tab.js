// @ts-check
// The initiative's projects: adding them, and the list or timeline of them.
// Emits create and view ('list' or 'timeline').
//   <projects-tab org="acme" .initiative=${n} .editor=${e} ?can-write=${…} view="timeline">
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { useProjects } from '@/application/projects/queries.js';
import { toggled } from '@/domain/projects/plan.js';
import '../list/project-table.js';
import '../marks/plan-icon.js';
import '../timeline/project-timeline.js';

const views = [
  { key: 'list', icon: 'list', label: 'List' },
  { key: 'timeline', icon: 'gantt-chart', label: 'Timeline' },
];

class ProjectsTab extends Component {
  static props = {
    org: '',
    initiative: /** @type {import('@/domain/projects/types.js').Initiative | null} */ (null),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
    view: 'timeline',
  };

  setup() {
    this.classList.add('flex', 'min-h-0', 'flex-1', 'flex-col');
    const { org, initiative, canWrite, view } = this.props;
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const all = useProjects(org);
    const linked = computed(() => new Set(initiative()?.projects?.map((p) => p.id) ?? []));
    const toggle = (/** @type {string} */ id) => editor.save({ projects: toggled([...linked()], id) });
    const mine = computed(() => initiative()?.projects ?? []);

    return html`<div class="mb-3 flex flex-wrap items-center gap-2">
        ${when(
          canWrite,
          () => html`<ui-popover
              .width=${280}
              .trigger=${() => html`<button type="button" class=${btn({ size: 'sm' })}><ui-icon name="plus" size="14"></ui-icon> Add projects</button>`}
              .content=${() => html`${each(
                () => all.data() ?? [],
                (p) => p.id,
                (p) =>
                  menuItem(
                    { selected: () => linked().has(p.id), check: true, onClick: () => toggle(p.id) },
                    html`<plan-icon icon=${p.icon} color=${p.color} size="18"></plan-icon><span class="flex-1 truncate">${p.name}</span>`,
                  ),
              )}${when(() => !all.data()?.length, () => html`<p class="px-3 py-1.5 text-sm text-subtlest">No projects yet</p>`)}`}
            ></ui-popover>
            <button type="button" class=${btn({ variant: 'subtle', size: 'sm' })} @click=${() => this.emit('create')}><ui-icon name="plus" size="14"></ui-icon> Create project</button>`,
        )}
        <ui-segmented class="ml-auto" label="View" .options=${views} .value=${view} @update=${(/** @type {CustomEvent} */ e) => this.emit('view', e.detail)}></ui-segmented>
      </div>
      ${() =>
        view() === 'list'
          ? html`<project-table org=${org.peek()} .projects=${mine} empty="No projects in this initiative yet."></project-table>`
          : html`<project-timeline org=${org.peek()} .projects=${mine} .editable=${canWrite} class="min-h-[380px] flex-1"></project-timeline>`}`;
  }
}
define('projects-tab', ProjectsTab);

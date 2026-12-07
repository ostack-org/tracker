// @ts-check
// Every project in the organization, as a list or on a timeline.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { navigate, useRoute, withQuery } from '@ostack/core/router/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useProjects } from '@/application/projects/queries.js';
import { inFilter, projectFilterLabels as labels, searchProjects } from '@/domain/projects/plan.js';
import '../plan-form-dialog.js';
import '../timeline/project-timeline.js';
import './project-table.js';

const welcome = [
  { icon: 'layers', text: 'Work items from any space, gathered toward one goal' },
  { icon: 'flag', text: 'A lead, a target date and milestones along the way' },
  { icon: 'trending-up', text: 'Progress from its work items, on a list or a timeline' },
];
const views = [
  { key: 'list', icon: 'list', label: 'List' },
  { key: 'timeline', icon: 'gantt-chart', label: 'Timeline' },
];

class ProjectsView extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('block', 'h-full');
    const { org } = this.props;
    const route = useRoute();
    const projects = useProjects(org);
    const view = computed(() => (route()?.query.view === 'timeline' ? 'timeline' : 'list'));
    /** @param {string} v */
    const setView = (v) => {
      const r = /** @type {import('@ostack/core/router/index.js').Route} */ (route.peek());
      navigate(withQuery(r.path, { ...r.query, view: v === 'list' ? undefined : v }), { replace: true });
    };
    const filter = signal(/** @type {import('@/domain/projects/plan.js').ProjectFilter} */ ('active'));
    const query = signal('');
    const creating = signal(false);
    const { canWrite } = useOrgRole(org);
    const rows = computed(() => searchProjects(projects.data() ?? [], filter(), query()));
    // No projects at all, as opposed to none matching the filters.
    const empty = computed(() => projects.data()?.length === 0);
    const count = (/** @type {import('@/domain/projects/plan.js').ProjectFilter} */ f) => (projects.data() ?? []).filter((p) => inFilter(p, f)).length;
    const tableEmpty = computed(() => (projects.data()?.length ? 'No projects match.' : 'No projects yet. Projects gather work from any space toward one goal.'));

    const page = html`<div class="page flex h-full flex-col">
      <ui-page-header title="Projects" class="mb-5">
        ${when(canWrite, () => html`<button slot="actions" type="button" class=${btn({ variant: 'primary' })} @click=${() => creating.set(true)}><ui-icon name="plus" size="16"></ui-icon> New project</button>`)}
      </ui-page-header>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <ui-search-input class="w-56" label="Search projects" .value=${query} @update=${(/** @type {CustomEvent<string>} */ e) => query.set(e.detail)}></ui-search-input>
        <ui-popover
          .width=${200}
          .trigger=${() => html`<button type="button" class=${() => `${btn()} ${filter() !== 'all' ? 'bg-selected text-selected-text' : ''}`}>Status: ${() => labels[filter()]} <ui-icon name="chevron-down" size="16"></ui-icon></button>`}
          .content=${(/** @type {() => void} */ close) =>
            /** @type {const} */ (['active', 'completed', 'all']).map((f) =>
              menuItem({ selected: () => filter() === f, onClick: () => (close(), filter.set(f)) }, html`<span class="flex-1">${labels[f]}</span><span class="text-xs text-subtlest">${() => count(f)}</span>`),
            )}
        ></ui-popover>
        <ui-segmented class="ml-auto" label="View" .options=${views} .value=${view} @update=${(/** @type {CustomEvent} */ e) => setView(e.detail)}></ui-segmented>
      </div>
      ${when(projects.error, () => html`<p class="error-text" role="alert">${() => errorMessage(projects.error())}</p>`)}
      ${() =>
        view() === 'list'
          ? html`<project-table org=${org.peek()} .projects=${rows} .empty=${tableEmpty}></project-table>`
          : html`<project-timeline org=${org.peek()} .projects=${rows} .editable=${canWrite} class="min-h-[420px] flex-1"></project-timeline>`}
    </div>`;

    return html`${when(
        empty,
        () => html`<ui-welcome
          eyebrow="Projects"
          title="Ship work that spans teams."
          description="A project brings together the work behind one outcome, wherever it lives, so everyone can see how close it is and what is left."
          .points=${welcome}
        >
          ${when(
            canWrite,
            () => html`<button type="button" class=${btn({ variant: 'primary', size: 'lg' })} @click=${() => creating.set(true)}><ui-icon name="plus" size="18"></ui-icon> Create your first project</button>`,
            () => html`<p class="text-sm text-subtlest">Members can create projects.</p>`,
          )}
        </ui-welcome>`,
        () => page,
      )}
      ${when(creating, () => html`<plan-form-dialog org=${org.peek()} kind="project" @close=${() => creating.set(false)}></plan-form-dialog>`)}`;
  }
}
define('projects-view', ProjectsView);

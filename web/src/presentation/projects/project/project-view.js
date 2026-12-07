// @ts-check
// One project, laid out like a work item: title and sections on the left,
// the status button and a Details panel on the right.
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { askToConfirm } from '@ostack/ui/index.js';
import { useCollapse } from '@/shared/composables/collapse.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useProject } from '@/application/projects/queries.js';
import { usePlanEditor } from '@/application/projects/usePlanEditor.js';
import { percent } from '@/domain/projects/plan.js';
import { useQueryTab } from '../use-query-tab.js';
import '../record/plan-header.js';
import '../record/plan-sidebar.js';
import '../record/updates-feed.js';
import './items-tab.js';
import './overview-tab.js';
import './project-details.js';

class ProjectView extends Component {
  static props = { org: '', id: '' };

  setup() {
    this.classList.add('block', 'h-full');
    const { org, id } = this.props;
    const project = useProject(org, id);
    const p = computed(() => project.data());
    const { canWrite } = useOrgRole(org);
    const editor = usePlanEditor('projects', () => org(), () => id(), () => p());
    const { tab, set: setTab } = useQueryTab(['overview', 'items', 'updates']);
    const tabs = computed(() => [
      { key: 'overview', label: 'Overview', icon: 'layout-dashboard' },
      { key: 'items', label: 'Work items', icon: 'list-checks', count: p()?.progress.total },
      { key: 'updates', label: 'Updates', icon: 'message-square' },
    ]);
    const sections = useCollapse({ description: true, milestones: true, update: true });
    const panels = useCollapse({ details: true, progress: true });
    const panelState = computed(() => ({ details: panels.open('details'), progress: panels.open('progress') }));

    async function remove() {
      const sure = await askToConfirm({
        title: `Delete the project “${p.peek()?.name}”?`,
        message: 'Its work items stay in their spaces.',
        action: 'Delete',
        danger: true,
      });
      if (!sure) return;
      await editor.remove();
      navigate(`/${org.peek()}/projects`, { replace: true });
    }

    return html`${when(
      project.error,
      () => html`<div class="p-10 text-center text-subtle">${() => errorMessage(project.error())}</div>`,
      () =>
        when(
          p,
          () => html`<ui-detail-layout>
            <plan-header .parent=${computed(() => ({ label: 'Projects', to: `/${org()}/projects` }))} .record=${p} label="Project name" .editor=${editor} .canWrite=${canWrite}></plan-header>
            <ui-tabs class="mb-5 mt-3" .tabs=${tabs} .value=${tab} @update=${(/** @type {CustomEvent} */ e) => setTab(e.detail)}></ui-tabs>
            ${when(editor.error, () => html`<p class="mb-3 error-text" role="alert">${editor.error}</p>`)}
            ${() => {
              const t = tab();
              if (t === 'overview')
                return html`<overview-tab
                  .project=${p}
                  .editor=${editor}
                  .canWrite=${canWrite}
                  .isOpen=${(/** @type {string} */ k) => sections.open(/** @type {any} */ (k))}
                  @fold=${(/** @type {CustomEvent} */ e) => sections.set(e.detail.key, e.detail.open)}
                  @view-updates=${() => setTab('updates')}
                ></overview-tab>`;
              if (t === 'items') return html`<items-tab org=${org.peek()} .project=${p} .editor=${editor} .canWrite=${canWrite}></items-tab>`;
              return html`<updates-feed org=${org.peek()} kind="projects" id=${id.peek()} .canWrite=${canWrite}></updates-feed>`;
            }}
            <div slot="aside">
              <plan-sidebar
                .open=${panelState}
                .record=${p}
                kind="project"
                .canWrite=${canWrite}
                @status=${(/** @type {CustomEvent} */ e) => editor.save({ status: e.detail })}
                @update=${() => setTab('updates')}
                @remove=${remove}
                @fold=${(/** @type {CustomEvent} */ e) => panels.set(e.detail.key, e.detail.open)}
              >
                <project-details slot="details" org=${org.peek()} .project=${p} .editor=${editor} .canWrite=${canWrite}></project-details>
                <span slot="progress"
                  >${() => p()?.progress.done} of ${() => p()?.progress.total} work items done · ${() => p()?.progress.started} in progress · ${() => percent(/** @type {any} */ (p()).progress)}%</span
                >
              </plan-sidebar>
            </div>
          </ui-detail-layout>`,
        ),
    )}`;
  }
}
define('project-view', ProjectView);

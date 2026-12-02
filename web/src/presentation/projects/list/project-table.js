// @ts-check
// Projects as table rows: health, priority, lead, target date, status, progress.
//   <project-table org="acme" .projects=${list} empty="No projects.">
import { Component, define, each, html, when } from '@/shared/reactive/index.js';
import { navigate } from '@/shared/router/index.js';
import { shortDate } from '@/shared/lib/format.js';
import { priorityName } from '@/domain/projects/plan.js';
import '@/presentation/issues/index.js';
import '../marks/health-badge.js';
import '../marks/plan-icon.js';
import '../marks/plan-progress.js';
import '../marks/plan-status.js';

class ProjectTable extends Component {
  static props = { org: '', projects: /** @type {import('@/domain/projects/types.js').Project[]} */ ([]), empty: '' };

  setup() {
    this.classList.add('block', 'overflow-x-auto', 'rounded-md', 'border', 'border-border');
    const { org, projects, empty } = this.props;
    /** @param {import('@/domain/projects/types.js').Project} p */
    const row = (p) => html`<tr class="h-10 cursor-pointer border-t border-border hover:bg-hover" @click=${() => navigate(`/${org.peek()}/projects/${p.id}`)}>
      <td class="pl-3 pr-2">
        <div class="flex min-w-0 items-center gap-2.5">
          <plan-icon icon=${p.icon} color=${p.color} size="20"></plan-icon>
          <div class="min-w-0 truncate">
            <a href=${`/${org.peek()}/projects/${p.id}`} class="row-link block truncate" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${p.name}</a>
          </div>
        </div>
      </td>
      <td class="px-2"><health-badge .health=${p.health} empty="–"></health-badge></td>
      <td class="px-2">${p.priority ? html`<priority-icon priority=${priorityName(p.priority)}></priority-icon>` : html`<span class="text-subtlest">–</span>`}</td>
      <td class="px-2"><div class="flex items-center gap-2"><ui-person-name .person=${p.lead} size="22"></ui-person-name></div></td>
      <td class=${`px-2 ${p.target_date ? 'text-text' : 'text-subtlest'}`}>${p.target_date ? shortDate(p.target_date) : '–'}</td>
      <td class="px-2"><plan-status status=${p.status}></plan-status></td>
      <td class="px-2"><plan-progress .progress=${p.progress}></plan-progress></td>
    </tr>`;

    return html`<table class="w-full min-w-[860px] border-collapse text-sm">
      <thead>
        <tr>
          <th class="table-head pl-3">Project</th>
          <th class="table-head w-32">Health</th>
          <th class="table-head w-20">Priority</th>
          <th class="table-head w-44">Lead</th>
          <th class="table-head w-32">Target date</th>
          <th class="table-head w-36">Status</th>
          <th class="table-head w-44">Progress</th>
        </tr>
      </thead>
      <tbody>
        ${each(projects, (p) => p, row)}
        ${when(() => !projects().length, () => html`<tr><td colspan="7" class="empty">${() => empty() || 'No projects.'}</td></tr>`)}
      </tbody>
    </table>`;
  }
}
define('project-table', ProjectTable);

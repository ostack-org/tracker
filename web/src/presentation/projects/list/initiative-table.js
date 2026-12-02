// @ts-check
// Initiatives as table rows: health, project count, owner, target date, status, progress.
//   <initiative-table org="acme" .initiatives=${list} empty="…">
import { Component, define, each, html, when } from '@/shared/reactive/index.js';
import { navigate } from '@/shared/router/index.js';
import { shortDate } from '@/shared/lib/format.js';
import '../marks/health-badge.js';
import '../marks/plan-icon.js';
import '../marks/plan-progress.js';
import '../marks/plan-status.js';

class InitiativeTable extends Component {
  static props = { org: '', initiatives: /** @type {import('@/domain/projects/types.js').Initiative[]} */ ([]), empty: '' };

  setup() {
    this.classList.add('block', 'overflow-x-auto', 'rounded-md', 'border', 'border-border');
    const { org, initiatives, empty } = this.props;
    /** @param {import('@/domain/projects/types.js').Initiative} n */
    const row = (n) => html`<tr class="h-10 cursor-pointer border-t border-border hover:bg-hover" @click=${() => navigate(`/${org.peek()}/initiatives/${n.id}`)}>
      <td class="pl-3 pr-2">
        <div class="flex min-w-0 items-center gap-2.5">
          <plan-icon icon=${n.icon} color=${n.color} size="20"></plan-icon>
          <div class="min-w-0">
            <a href=${`/${org.peek()}/initiatives/${n.id}`} class="row-link block truncate" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${n.name}</a>
          </div>
        </div>
      </td>
      <td class="px-2"><health-badge .health=${n.health} empty="–"></health-badge></td>
      <td class="px-2">${n.project_count}</td>
      <td class="px-2"><div class="flex items-center gap-2"><ui-person-name .person=${n.owner} size="22"></ui-person-name></div></td>
      <td class=${`px-2 ${n.target_date ? 'text-text' : 'text-subtlest'}`}>${n.target_date ? shortDate(n.target_date) : '–'}</td>
      <td class="px-2"><plan-status status=${n.status} kind="initiative"></plan-status></td>
      <td class="px-2"><plan-progress .progress=${n.progress}></plan-progress></td>
    </tr>`;

    return html`<table class="w-full min-w-[820px] border-collapse text-sm">
      <thead>
        <tr>
          <th class="table-head pl-3">Initiative</th>
          <th class="table-head w-32">Health</th>
          <th class="table-head w-24">Projects</th>
          <th class="table-head w-44">Owner</th>
          <th class="table-head w-32">Target date</th>
          <th class="table-head w-28">Status</th>
          <th class="table-head w-44">Progress</th>
        </tr>
      </thead>
      <tbody>
        ${each(initiatives, (n) => n, row)}
        ${when(() => !initiatives().length, () => html`<tr><td colspan="7" class="empty">${empty}</td></tr>`)}
      </tbody>
    </table>`;
  }
}
define('initiative-table', InitiativeTable);

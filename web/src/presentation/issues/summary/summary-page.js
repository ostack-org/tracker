// @ts-check
// A space's summary: the numbers behind its work, as small charts.
//   <summary-page org="acme" space="PAY">
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useSearch } from '@/application/issues/queries.js';
import './epic-progress.js';
import './priority-breakdown.js';
import './recent-stats.js';
import './status-overview.js';
import './team-workload.js';
import './types-of-work.js';

class SummaryPage extends Component {
  static props = { org: '', space: '' };

  setup() {
    this.classList.add('page', 'block', 'overflow-y-auto');
    const { org, space } = this.props;
    const issues = useSearch(org, () => ({ spaces: [space()] }), 2000);
    const cards = computed(() => issues.data() ?? []);

    return html`${when(
        issues.error,
        () => html`<p class="error-text" role="alert">${() => errorMessage(issues.error())}</p>`,
      )}
      <recent-stats .cards=${cards}></recent-stats>
      <div class="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
        <status-overview .cards=${cards}></status-overview>
        <priority-breakdown .cards=${cards}></priority-breakdown>
        <types-of-work .cards=${cards}></types-of-work>
        <team-workload .cards=${cards}></team-workload>
        <epic-progress .cards=${cards}></epic-progress>
      </div>`;
  }
}
define('summary-page', SummaryPage);

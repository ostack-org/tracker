// @ts-check
// Every work item of a space as a table.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useCardFilter, useSearch } from '@/application/issues/index.js';
import { canEditSpace } from '@/domain/spaces/index.js';
import { useSpaces } from '@/application/spaces/index.js';
import '@/presentation/issues/index.js';
import './create/create-issue-dialog.js';

class ListView extends Component {
  static props = { org: '', space: '' };

  setup() {
    this.classList.add('flex', 'h-full', 'flex-col');
    const { org, space } = this.props;
    const issues = useSearch(org, () => ({ spaces: [space()] }), 1000);
    const all = computed(() => issues.data() ?? []);
    const f = useCardFilter(all);
    const visible = computed(() => all().filter(f.match));
    const spaces = useSpaces(org);
    const canEdit = computed(() => canEditSpace(spaces.data()?.find((s) => s.key === space())));
    const newIssue = signal(false);
    const empty = computed(() => (issues.loading() ? 'Loading…' : 'No work items match.'));

    return html`<div class="flex items-center gap-2 px-6 py-4 max-sm:px-4">
        <filter-bar .f=${f} placeholder="Search list"></filter-bar>
        <span class="ml-auto text-sm text-subtle">${() => visible().length} work item${() => (visible().length === 1 ? '' : 's')}</span>
        ${when(
          canEdit,
          () => html`<button type="button" class=${btn({ variant: 'primary' })} @click=${() => newIssue.set(true)}>
            <ui-icon name="plus" size="16" stroke="2.5"></ui-icon> Create
          </button>`,
        )}
      </div>
      ${when(issues.error, () => html`<p class="px-6 error-text" role="alert">${() => errorMessage(issues.error())}</p>`)}
      <div class="min-h-0 flex-1 overflow-auto px-6 pb-6 max-sm:px-4">
        <issue-table .cards=${visible} .empty=${empty}></issue-table>
      </div>
      ${when(
        newIssue,
        () => html`<create-issue-dialog org=${org.peek()} space=${space.peek()} @close=${() => newIssue.set(false)}></create-issue-dialog>`,
      )}`;
  }
}
define('list-view', ListView);

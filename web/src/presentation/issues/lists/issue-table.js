// @ts-check
// A table of work items, as in the list view; opening one puts it in the URL.
//   <issue-table .cards=${cards} empty="No work items">
import { Component, computed, define, each, html, signal, when } from '@/shared/reactive/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { nextSort, sortCards } from '@/domain/issues/cardSort.js';
import { issueTableRow } from './issue-table-row.js';

/** @type {{ id: import('@/domain/issues/cardSort.js').SortColumn, label: string, cls: string }[]} */
const columns = [
  { id: 'key', label: 'Key', cls: 'w-32 pl-4' },
  { id: 'title', label: 'Summary', cls: 'min-w-72' },
  { id: 'status', label: 'Status', cls: 'w-36' },
  { id: 'assignee', label: 'Assignee', cls: 'w-48' },
  { id: 'priority', label: 'Priority', cls: 'w-28' },
  { id: 'updated', label: 'Updated', cls: 'w-32' },
];

export class IssueTable extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Card[]} */ cards: [], empty: '' };

  setup() {
    this.classList.add('block', 'overflow-auto');
    const { openIssue } = useIssueLink();
    const sort = signal(/** @type {import('@/domain/issues/cardSort.js').Sort} */ (null));
    const rows = computed(() => sortCards(this.props.cards(), sort()));

    return html`<table class="w-full min-w-[960px] border-collapse text-sm">
      <thead class="sticky top-0 z-10 bg-surface">
        <tr>
          ${columns.map(
            (c) => html`<th class=${`table-head ${c.cls}`}>
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-hover"
                @click=${() => sort.update((s) => nextSort(s, c.id))}
              >
                ${c.label}
                ${() =>
                  sort()?.by === c.id
                    ? html`<ui-icon name=${sort()?.asc ? 'chevron-up' : 'chevron-down'} size="14"></ui-icon>`
                    : null}
              </button>
            </th>`,
          )}
        </tr>
      </thead>
      <tbody>
        ${each(
          rows,
          (c) => c.id,
          (c) => issueTableRow(c, () => openIssue(c.key)),
        )}
        ${when(
          () => !rows().length,
          () => html`<tr>
            <td colspan=${columns.length} class="empty">${() => this.props.empty() || 'No work items'}</td>
          </tr>`,
        )}
      </tbody>
    </table>`;
  }
}
define('issue-table', IssueTable);

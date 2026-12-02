// @ts-check
// The landing page of an organization: recent spaces, your work, recent work.
//   <for-you-page org="acme">
import { Component, computed, define, each, html, signal, when } from '@/shared/reactive/index.js';
import { useSession } from '@/application/identity/index.js';
import { useSpaces } from '@/application/spaces/index.js';
import { useSearch } from '@/application/issues/queries.js';
import { spaceKeyOf } from '@/domain/spaces/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import '@/presentation/spaces/index.js';
import { recentIssueRow } from './recent-issue-row.js';

const tabs = /** @type {const} */ ([
  ['assigned', 'Assigned to me'],
  ['worked', 'Recently updated'],
]);

class ForYouPage extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('page', 'mx-auto', 'block', 'max-w-[1100px]');
    const org = this.props.org;
    const session = useSession();
    const { openIssue } = useIssueLink();
    const spaces = useSpaces(org);
    const mine = useSearch(org, { assignees: ['me'], status_categories: ['todo', 'in_progress'] }, 200);
    const recent = useSearch(org, {}, 30);
    const tab = signal(/** @type {'assigned' | 'worked'} */ ('assigned'));
    const rows = computed(() => (tab() === 'assigned' ? mine.data() : recent.data()) ?? []);
    const first = computed(() => session.me()?.user.display_name.split(' ')[0] ?? '');
    /** @param {string} key */
    const spaceName = (key) => spaces.data()?.find((s) => s.key === spaceKeyOf(key))?.name ?? spaceKeyOf(key);
    /** @param {string} space */
    const openCount = (space) => (mine.data() ?? []).filter((c) => spaceKeyOf(c.key) === space).length;

    return html`<ui-page-header title="For you" class="mb-5"></ui-page-header>
      <section class="mb-8">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="section-title">Recent spaces</h2>
          <a href=${() => `/${org()}/spaces`} class="link text-sm">View all spaces</a>
        </div>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          ${each(
            () => spaces.data()?.slice(0, 4),
            (s) => s.key,
            (s) => html`<a href=${() => `/${org()}/spaces/${s.key}`} class="card card-link">
              <div class="mb-3 flex items-center gap-3">
                <space-icon .space=${s} size="32"></space-icon>
                <div class="min-w-0">
                  <div class="truncate font-semibold text-text">${s.name}</div>
                  <div class="text-xs text-subtle">${s.key}</div>
                </div>
              </div>
              <div class="text-xs text-subtle">${() => openCount(s.key)} open work items assigned to you</div>
            </a>`,
          )}
        </div>
      </section>

      <section>
        <div class="mb-3 flex gap-1" role="tablist">
          ${tabs.map(
            ([id, label]) => html`<button
              type="button"
              role="tab"
              aria-selected=${() => String(tab() === id)}
              class=${() => `pill-tab ${tab() === id ? 'pill-active' : 'pill-idle'}`}
              @click=${() => tab.set(id)}
            >
              ${label}
              ${id === 'assigned'
                ? when(
                    () => !!mine.data(),
                    () => html`<span class="ml-0.5 rounded-full bg-neutral px-1.5 text-xs">${() => mine.data()?.length}</span>`,
                  )
                : null}
            </button>`,
          )}
        </div>
        ${when(
          () => tab() === 'assigned' && !!mine.data() && !mine.data()?.length,
          () => html`<p class="empty">Nothing assigned to you, ${first}. Enjoy the quiet.</p>`,
        )}
        <ul>
          ${each(
            rows,
            (c) => c.id,
            (c) => recentIssueRow(c, spaceName(c.key), () => openIssue(c.key)),
          )}
        </ul>
      </section>`;
  }
}
define('for-you-page', ForYouPage);

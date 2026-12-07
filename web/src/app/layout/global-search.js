// @ts-check
// Search every work item by key or title words.
//   <global-search org="acme">
import { Component, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { useQuickSearch } from '@/application/issues/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import '@/presentation/issues/index.js';
import { menuItem, typed, uid } from '@ostack/ui/index.js';

class GlobalSearch extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('relative', 'block', 'min-w-0', 'flex-1');
    const { query, results, active, step } = useQuickSearch(() => this.props.org());
    const { openIssue } = useIssueLink();
    const focused = signal(false);
    const id = uid('search');
    /** @param {import('@/domain/issues/types.js').Card | undefined} c */
    const open = (c) => {
      if (!c) return;
      openIssue(c.key);
      query.set('');
      /** @type {HTMLElement | null} */ (document.activeElement)?.blur();
    };
    /** @param {KeyboardEvent} e */
    const nav = (e) => {
      if (e.key === 'ArrowDown') (step(1), e.preventDefault());
      else if (e.key === 'ArrowUp') (step(-1), e.preventDefault());
      else if (e.key === 'Enter') open(results()[active()]);
      else if (e.key === 'Escape') /** @type {HTMLElement} */ (e.target).blur();
    };

    return html`<label for=${id} class="absolute left-2.5 top-1/2 flex -translate-y-1/2 cursor-text text-subtle"
        ><ui-icon name="search" size="16"></ui-icon><span class="sr-only">Search work items</span></label
      >
      <input
        id=${id}
        class="input border-border pl-8"
        placeholder="Search"
        .value=${query}
        @input=${typed(query)}
        @focus=${() => focused.set(true)}
        @blur=${() => focused.set(false)}
        @keydown=${nav}
      />
      ${when(
        () => focused() && query().trim(),
        () => html`<div
          class="menu absolute inset-x-0 top-9 max-h-96 overflow-y-auto"
          @mousedown=${(/** @type {Event} */ e) => e.preventDefault()}
        >
          <div class="menu-heading">Work items</div>
          ${each(
            results,
            (c) => c.id,
            (c, i) =>
              menuItem(
                { selected: () => i === active(), onClick: () => open(c) },
                html`<type-icon type=${c.type}></type-icon>
                  <span class="min-w-0 flex-1 truncate">${c.title}</span>
                  <span class="key shrink-0 text-subtlest">${c.key}</span>
                  <status-pill name=${c.status.name} category=${c.status.category} .color=${c.status.color ?? null}></status-pill>`,
              ),
          )}
          ${when(() => !results().length, () => html`<p class="px-3 py-2 text-subtlest">No matching work items</p>`)}
        </div>`,
      )}`;
  }
}
define('global-search', GlobalSearch);

// @ts-check
// The status and details on the right.
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { ago, dateTime, shortDate } from '@/shared/lib/format.js';
import '../marks/status-select.js';
import { useDialog } from './context.js';
import './issue-details.js';

class IssueSidebar extends Component {
  setup() {
    this.classList.add(...'block w-[380px] shrink-0 overflow-y-auto px-6 pb-8 max-md:w-full max-md:border-t max-md:border-border max-md:bg-overlay max-md:pt-4 max-sm:px-4'.split(' '));
    const { work, sections } = useDialog(this);
    const i = () => /** @type {import('@/domain/issues/types.js').Issue} */ (work.item());
    const locked = computed(() => !work.canEdit());
    const color = computed(() => i().status.color ?? null);

    return html`<div class="mb-4 flex items-center gap-2">
        <status-select
          org=${work.org()}
          issue-key=${() => i().key}
          name=${() => i().status.name}
          category=${() => i().status.category}
          .color=${color}
          version=${() => i().version}
          .disabled=${locked}
          variant="button"
          @error=${(/** @type {CustomEvent<string>} */ e) => work.error.set(e.detail)}
          @changed=${() => work.refresh()}
        ></status-select>
        ${when(() => i().resolution, () => html`<span class="text-sm text-subtle">${() => i().resolution?.name}</span>`)}
      </div>
      <div>
        <button
          type="button"
          class="-ml-1 flex h-9 w-full items-center gap-1.5 rounded-md px-1 text-xs font-medium text-subtlest hover:text-subtle"
          @click=${() => sections.toggle('details')}
        >
          <ui-icon name=${() => (sections.open('details') ? 'chevron-down' : 'chevron-right')} size="14"></ui-icon> Details
        </button>
        ${when(() => sections.open('details'), () => html`<issue-details></issue-details>`)}
      </div>
      <div class="mt-2 space-y-0.5 border-t border-border pt-4 text-xs text-subtlest">
        <p title=${() => dateTime(i().created_at)}>
          Created ${() => shortDate(i().created_at)}${() => (i().creator ? ` by ${i().creator?.display_name}` : '')}
        </p>
        <p title=${() => dateTime(i().updated_at)}>Updated ${() => ago(i().updated_at)}</p>
        ${when(
          () => i().resolved_at,
          () => html`<p title=${() => dateTime(i().resolved_at)}>Resolved ${() => shortDate(i().resolved_at)}</p>`,
        )}
      </div>`;
  }
}
define('issue-sidebar', IssueSidebar);

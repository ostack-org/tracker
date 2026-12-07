// @ts-check
// Initiatives group projects toward a larger goal, across every space.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useInitiatives } from '@/application/projects/queries.js';
import '../plan-form-dialog.js';
import './initiative-table.js';

const filters = /** @type {const} */ (['all', 'active', 'planned', 'completed']);
const title = (/** @type {string} */ f) => f[0].toUpperCase() + f.slice(1);
const welcome = [
  { icon: 'layers', text: 'Several projects under one goal' },
  { icon: 'compass', text: 'Planned, active or completed, with the dates they aim for' },
  { icon: 'telescope', text: 'One view of the big picture across every space' },
];

class InitiativesView extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('block', 'h-full');
    const { org } = this.props;
    const initiatives = useInitiatives(org);
    const { canWrite } = useOrgRole(org);
    const filter = signal(/** @type {(typeof filters)[number]} */ ('all'));
    const rows = computed(() => (initiatives.data() ?? []).filter((n) => filter() === 'all' || n.status === filter()));
    const creating = signal(false);
    // No initiatives at all, as opposed to none with the chosen status.
    const empty = computed(() => initiatives.data()?.length === 0);
    const tableEmpty = computed(() => (initiatives.data()?.length ? 'No initiatives match.' : 'No initiatives yet. Initiatives group projects toward a company goal.'));

    const page = html`<div class="page">
      <ui-page-header title="Initiatives" class="mb-5">
        ${when(canWrite, () => html`<button slot="actions" type="button" class=${btn({ variant: 'primary' })} @click=${() => creating.set(true)}><ui-icon name="plus" size="16"></ui-icon> New initiative</button>`)}
      </ui-page-header>
      <div class="mb-4 flex items-center gap-2">
        <ui-popover
          .width=${200}
          .trigger=${() => html`<button type="button" class=${() => `${btn()} ${filter() !== 'all' ? 'bg-selected text-selected-text' : ''}`}>Status: ${() => title(filter())} <ui-icon name="chevron-down" size="16"></ui-icon></button>`}
          .content=${(/** @type {() => void} */ close) => filters.map((f) => menuItem({ selected: () => filter() === f, onClick: () => (close(), filter.set(f)) }, title(f)))}
        ></ui-popover>
      </div>
      ${when(initiatives.error, () => html`<p class="error-text" role="alert">${() => errorMessage(initiatives.error())}</p>`)}
      <initiative-table org=${org.peek()} .initiatives=${rows} .empty=${tableEmpty}></initiative-table>
    </div>`;

    return html`${when(
        empty,
        () => html`<ui-welcome
          eyebrow="Initiatives"
          title="Line your projects up behind a goal."
          description="An initiative groups the projects that serve a larger company goal, so you can see how the big picture moves, not just each project on its own."
          .points=${welcome}
        >
          ${when(
            canWrite,
            () => html`<button type="button" class=${btn({ variant: 'primary', size: 'lg' })} @click=${() => creating.set(true)}><ui-icon name="plus" size="18"></ui-icon> Create your first initiative</button>`,
            () => html`<p class="text-sm text-subtlest">Members can create initiatives.</p>`,
          )}
        </ui-welcome>`,
        () => page,
      )}
      ${when(creating, () => html`<plan-form-dialog org=${org.peek()} kind="initiative" @close=${() => creating.set(false)}></plan-form-dialog>`)}`;
  }
}
define('initiatives-view', InitiativesView);

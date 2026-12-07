// @ts-check
// Every space you can see: join, leave or open one, or create a new one.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useOrgRole } from '@/application/identity/index.js';
import { useSpaces } from '@/application/spaces/queries.js';
import { useMembership } from '@/application/spaces/useMembership.js';
import { accessLabel, canJoinSpace } from '@/domain/spaces/space.js';
import { btn } from '@ostack/ui/index.js';
import './create-space-dialog.js';
import './space-icon.js';

const welcome = [
  { icon: 'kanban-square', text: 'Its own work items, boards and sprints' },
  { icon: 'workflow', text: 'A workflow and fields that fit how the team works' },
  { icon: 'users', text: 'Open to the whole organization, or private to its members' },
];

class SpacesPage extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('block', 'h-full');
    const org = this.props.org;
    const spaces = useSpaces(org);
    const { join, leave } = useMembership(org);
    const { canWrite } = useOrgRole(org);
    const error = computed(() => {
      const e = join.error() ?? leave.error();
      return e ? errorMessage(e) : '';
    });
    const busy = computed(() => join.pending() || leave.pending());
    const q = signal('');
    const creating = signal(false);
    // No spaces at all, as opposed to none matching the search.
    const empty = computed(() => spaces.data()?.length === 0);
    const rows = computed(() => {
      const t = q().trim().toLowerCase();
      return (spaces.data() ?? []).filter(
        (s) => !t || s.name.toLowerCase().includes(t) || s.key.toLowerCase().includes(t),
      );
    });
    const create = () => creating.set(true);

    /** @param {import('@/domain/spaces/types.js').Space} s */
    const membership = (s) =>
      canJoinSpace(s)
        ? html`<button type="button" class=${btn({ size: 'sm' })} .disabled=${busy} @click=${() => join.mutate(s.key)}>
            Join
          </button>`
        : s.member
          ? html`<button
              type="button"
              class=${btn({ size: 'sm', variant: 'subtle' })}
              .disabled=${busy}
              @click=${() => leave.mutate(s.key)}
            >
              Leave
            </button>`
          : null;

    const list = () => html`<div class="page">
      <ui-page-header title="Spaces" class="mb-5">
        ${when(
          canWrite,
          () =>
            html`<button slot="actions" type="button" class=${btn({ variant: 'primary' })} @click=${create}>
              <ui-icon name="plus" size="16"></ui-icon> New space
            </button>`,
        )}
      </ui-page-header>
      <ui-search-input
        label="Search spaces"
        class="mb-4 w-56"
        .value=${q}
        @update=${(/** @type {CustomEvent<string>} */ e) => q.set(e.detail)}
      ></ui-search-input>
      ${when(spaces.error, () => html`<p class="error-text" role="alert">${() => errorMessage(spaces.error())}</p>`)}
      ${when(
        error,
        () =>
          html`<ui-error-banner
            class="mb-4"
            @dismiss=${() => {
              join.reset();
              leave.reset();
            }}
            >${error}</ui-error-banner
          >`,
      )}
      <div class="overflow-x-auto">
        <table class="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr>
              <th class="table-head">Name</th>
              <th class="table-head w-32">Key</th>
              <th class="table-head w-40">Access</th>
              <th class="table-head w-60">Space lead</th>
              <th class="table-head w-28"><span class="sr-only">Membership</span></th>
            </tr>
          </thead>
          <tbody>
            ${each(
              rows,
              (s) => s.key,
              (s) => html`<tr class="h-10 border-b border-border hover:bg-hover">
                <td class="px-2">
                  <a href=${`/${org.peek()}/spaces/${s.key}`} class="flex items-center gap-2"
                    ><space-icon .space=${s} size="24"></space-icon><span class="row-link">${s.name}</span></a
                  >
                </td>
                <td class="px-2 text-text">${s.key}</td>
                <td class="px-2 text-text">
                  <span class="inline-flex items-center gap-1.5"
                    >${s.access === 'private'
                      ? html`<ui-icon name="lock" size="14" class="text-subtle"></ui-icon>`
                      : null}${accessLabel(s.access)}</span
                  >
                </td>
                <td class="px-2">
                  <div class="flex items-center gap-2">
                    <ui-avatar .person=${s.lead ?? null} size="24"></ui-avatar
                    ><span class=${s.lead ? '' : 'text-subtlest'}>${s.lead?.display_name ?? 'No lead'}</span>
                  </div>
                </td>
                <td class="px-2 text-right">${membership(s)}</td>
              </tr>`,
            )}
            ${when(
              () => !!spaces.data() && !rows().length,
              () => html`<tr>
                <td colspan="5" class="empty">No spaces match.</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
    </div>`;

    return html`${when(
        empty,
        () => html`<ui-welcome
          eyebrow="Spaces"
          title="Give your team a place to work."
          description="A space holds one team’s or one product’s work. Start with one; you can add more as you grow."
          .points=${welcome}
        >
          ${when(
            canWrite,
            () =>
              html`<button type="button" class=${btn({ variant: 'primary', size: 'lg' })} @click=${create}>
                <ui-icon name="plus" size="18"></ui-icon> Create your first space
              </button>`,
            () => html`<p class="text-sm text-subtlest">Members can create spaces.</p>`,
          )}
        </ui-welcome>`,
        list,
      )}
      ${when(
        creating,
        () => html`<create-space-dialog org=${org.peek()} @close=${() => creating.set(false)}></create-space-dialog>`,
      )}`;
  }
}
define('spaces-page', SpacesPage);

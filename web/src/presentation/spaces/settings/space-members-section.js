// @ts-check
// Who belongs to a space and with which role.
//   <space-members-section org="acme" space="PAY">
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { spaceRoles } from '@/domain/spaces/index.js';
import { useSpaceMembers } from '@/application/spaces/index.js';
import '@/presentation/identity/index.js';
import { askToConfirm, btn, menuItem } from '@ostack/ui/index.js';

/** @typedef {import('@/domain/spaces/types.js').SpaceMember} SpaceMember */

/** @param {SpaceMember} x */
const nameOf = (x) => x.user?.display_name ?? x.group?.name ?? 'Space lead';
/** @param {string} role */
const roleLabel = (role) => spaceRoles.find((r) => r.role === role)?.label ?? role;
const roleOptions = (/** @type {string} */ current) =>
  spaceRoles.map((r) => html`<option value=${r.role} ?selected=${r.role === current}>${r.label}</option>`);

export class SpaceMembersSection extends Component {
  static props = { org: '', space: '' };

  setup() {
    this.classList.add('mb-10', 'block');
    const org = this.props.org;
    const m = useSpaceMembers(org, this.props.space);
    const { canAdmin } = m;
    const newRole = signal(/** @type {import('@/domain/spaces/types.js').SpaceRole} */ ('Member'));
    const freeGroups = computed(() => (m.groups.data() ?? []).filter((g) => !m.groupIds().has(g.id)));

    /** @param {CustomEvent<string | null>} e */
    function addUser(e) {
      const id = e.detail;
      if (id && !m.userIds.peek().has(id)) m.add.mutate({ role: newRole.peek(), user_id: id });
    }
    /** @param {SpaceMember} x */
    async function remove(x) {
      if (await askToConfirm({ title: `Remove ${nameOf(x)} from the space?`, action: 'Remove', danger: true }))
        m.remove.mutate(x.id);
    }
    const clearError = () => {
      m.add.reset();
      m.setRole.reset();
      m.remove.reset();
    };

    /** @param {() => void} close */
    const groupMenu = (close) => html`${each(
        freeGroups,
        (g) => g.id,
        (g) =>
          menuItem(
            {
              onClick: () => {
                close();
                m.add.mutate({ role: newRole.peek(), group_id: g.id });
              },
            },
            html`<ui-icon name="users" size="16"></ui-icon>
              <span class="min-w-0 flex-1 truncate">${g.name}</span>
              <span class="text-xs text-subtlest">${g.members ?? 0}</span>`,
          ),
      )}${when(
        () => !freeGroups().length,
        () => html`<p class="px-3 py-2 text-subtlest">No groups to add</p>`,
      )}`;

    const toolbar = () => html`<div class="mb-3 flex flex-wrap items-center gap-2">
      <user-picker org=${org.peek()} .current=${null} .allowNone=${false} @pick=${addUser}>
        <button type="button" class=${btn({ variant: 'primary' })}>
          <ui-icon name="user-plus" size="16"></ui-icon> Add people
        </button>
      </user-picker>
      <ui-popover
        .width=${240}
        .trigger=${() => html`<button type="button" class=${btn()}>
          <ui-icon name="users" size="16"></ui-icon> Add a group
        </button>`}
        .content=${groupMenu}
      ></ui-popover>
      <label class="ml-auto flex items-center gap-2 text-sm text-subtle"
        >as
        <select
          class="input w-32"
          @change=${(/** @type {Event} */ e) =>
            newRole.set(/** @type {any} */ (/** @type {HTMLSelectElement} */ (e.target).value))}
        >
          ${roleOptions(newRole.peek())}
        </select>
      </label>
    </div>`;

    /** @param {SpaceMember} x */
    const row = (x) => html`<li class="flex h-12 items-center gap-3 px-3">
      ${x.user
        ? html`<ui-avatar .person=${x.user}></ui-avatar>`
        : html`<span class="grid size-6 shrink-0 place-items-center rounded-full bg-neutral text-subtle"
            ><ui-icon name="users" size="14"></ui-icon
          ></span>`}
      <span class="min-w-0 flex-1 truncate text-sm text-text"
        >${nameOf(x)}${x.group ? html`<span class="ml-1.5 text-xs text-subtlest">group</span>` : null}</span
      >
      ${when(
        () => canAdmin() && !x.is_space_lead,
        () => html`<select
            class="input input-sm w-32"
            aria-label=${`Role of ${nameOf(x)}`}
            @change=${(/** @type {Event} */ e) =>
              m.setRole.mutate({ id: x.id, role: /** @type {any} */ (/** @type {HTMLSelectElement} */ (e.target).value) })}
          >
            ${roleOptions(x.role)}
          </select>
          <button
            type="button"
            class=${btn({ variant: 'subtle', icon: true, compact: true })}
            aria-label=${`Remove ${nameOf(x)}`}
            title="Remove"
            @click=${() => remove(x)}
          >
            <ui-icon name="x" size="16"></ui-icon>
          </button>`,
        () => html`<span class="text-sm text-subtle">${roleLabel(x.role)}</span>`,
      )}
    </li>`;

    return html`<h2 class="section-title mb-1">Members</h2>
      <p class="mb-4 text-sm text-subtle">
        ${spaceRoles.map(
          (r, i) =>
            html`${i ? ' ' : ''}<strong class="font-medium text-text">${r.label}s</strong> ${r.about.toLowerCase()}.`,
        )}
        Organization admins can always manage the space.
      </p>
      ${when(m.error, () => html`<ui-error-banner class="mb-4" @dismiss=${clearError}>${m.error}</ui-error-banner>`)}
      ${when(canAdmin, toolbar)}
      <ul class="divide-y divide-border rounded-md border border-border">
        ${each(m.members, (x) => x.id, row)}
        ${when(
          () => !!m.list.data() && !m.members().length,
          () => html`<li class="px-3 py-3 text-subtle">No members yet.</li>`,
        )}
      </ul>`;
  }
}
define('space-members-section', SpaceMembersSection);

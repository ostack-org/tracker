// @ts-check
// Who belongs to the organization, and the link that lets more people join.
//   <org-members-section org="acme">
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { useMembers, useOrgRole } from '@/application/identity/index.js';
import '../invite-link-panel.js';

export class OrgMembersSection extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('mb-10', 'block');
    const { isAdmin } = useOrgRole(this.props.org);
    const members = useMembers(this.props.org);

    return html`<h2 class="section-title mb-1">Members</h2>
      <p class="mb-4 text-sm text-subtle">Everyone in the organization and their agents.</p>
      ${when(
        isAdmin,
        () => html`<h3 class="group-title mb-2">Invite people</h3>
          <invite-link-panel org=${this.props.org.peek()} class="mb-8 max-w-xl"></invite-link-panel>`,
      )}
      ${when(
        members.loading,
        () => html`<div class="text-sm text-subtlest">Loading…</div>`,
        () => html`<ul class="divide-y divide-border rounded-md border border-border">
          ${each(
            members.data,
            (m) => m.id,
            (m) => html`<li class="flex items-center gap-3 px-4 py-2.5 text-sm">
              <ui-avatar .person=${m}></ui-avatar>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-text">${m.display_name}</span>
                ${m.email ? html`<span class="block truncate text-xs text-subtle">${m.email}</span>` : null}
              </span>
              <ui-lozenge>${m.role}</ui-lozenge>
            </li>`,
          )}
        </ul>`,
      )}`;
  }
}
define('org-members-section', OrgMembersSection);

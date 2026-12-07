// @ts-check
// You: switch organization, your settings and tokens, log out.
//   <profile-menu org="acme">
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { useSession } from '@/application/identity/index.js';
import { menuItem } from '@ostack/ui/index.js';

class ProfileMenu extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('contents');
    const session = useSession();

    return html`<ui-popover
      align="end"
      .width=${240}
      .trigger=${() =>
        html`<button type="button" class="rounded-full p-1 hover:bg-hover" aria-label="Your profile">
          <ui-avatar .person=${session.person} size="24"></ui-avatar>
        </button>`}
      .content=${() => html`<div class="flex items-center gap-3 px-3 py-2">
          <ui-avatar .person=${session.person} size="32"></ui-avatar>
          <div class="min-w-0">
            <div class="truncate font-semibold">${() => session.me()?.user.display_name}</div>
            <div class="truncate text-xs text-subtlest">${() => session.me()?.user.email}</div>
          </div>
        </div>
        <div class="my-1 border-t border-border"></div>
        ${when(
          () => session.orgs().length > 1,
          () =>
            menuItem({ href: '/', close: true }, html`<ui-icon name="arrow-left-right" size="16"></ui-icon> Switch organization`),
        )}
        ${menuItem(
          { href: `/${this.props.org()}/settings/account`, close: true },
          html`<ui-icon name="key-round" size="16"></ui-icon> Settings &amp; API tokens`,
        )}
        ${menuItem(
          { close: true, onClick: () => session.logout() },
          html`<ui-icon name="log-out" size="16"></ui-icon> Log out`,
        )}`}
    ></ui-popover>`;
  }
}
define('profile-menu', ProfileMenu);

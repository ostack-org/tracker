// @ts-check
// The bar across the top: the sidebar toggle, the organization, search, the
// settings and profile menus. Emits toggle-sidebar.
//   <top-nav org="acme" .orgName=${…} .orgLogo=${…}>
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '@/presentation/identity/index.js';
import { btn } from '@ostack/ui/index.js';
import './global-search.js';
import './profile-menu.js';
import './settings-menu.js';

class TopNav extends Component {
  static props = { org: '', orgName: '', /** @type {string | null} */ orgLogo: null };

  setup() {
    this.classList.add(...'flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3'.split(' '));
    const org = this.props.org;
    return html`<div class="flex min-w-0 items-center gap-1 md:w-64">
        <button
          type="button"
          class=${btn({ variant: 'subtle', icon: true })}
          aria-label="Toggle sidebar"
          @click=${() => this.emit('toggle-sidebar')}
        >
          <ui-icon name="panel-left" size="18"></ui-icon>
        </button>
        <a href=${() => `/${org()}`} class="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-hover">
          <org-logo .logo=${this.props.orgLogo} size="24"></org-logo
          ><span class="truncate text-lead font-semibold text-text">${this.props.orgName}</span>
        </a>
      </div>

      <div class="relative mx-auto flex min-w-0 flex-1 items-center gap-2 md:max-w-[780px]">
        <global-search org=${org}></global-search>
      </div>

      <div class="flex shrink-0 items-center justify-end gap-1 md:w-64">
        <settings-menu org=${org}></settings-menu>
        <profile-menu org=${org}></profile-menu>
      </div>`;
  }
}
define('top-nav', TopNav);

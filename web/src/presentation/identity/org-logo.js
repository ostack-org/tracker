// @ts-check
// An organization's logo, or the app's mark when it has none.
//   <org-logo .logo=${sha} size="24">
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { logoUrl } from '@/domain/identity/setup.js';
import '@ostack/ui/index.js';

export class OrgLogo extends Component {
  static props = { /** @type {string | null | undefined} */ logo: null, size: 24 };

  setup() {
    this.classList.add('inline-flex', 'shrink-0');
    return html`${() => {
      const logo = this.props.logo();
      const size = this.props.size();
      return logo
        ? html`<img
            src=${logoUrl(logo)}
            alt=""
            class="shrink-0 rounded-md object-contain"
            style=${{ width: `${size}px`, height: `${size}px` }}
          />`
        : html`<logo-mark size=${size}></logo-mark>`;
    }}`;
  }
}
define('org-logo', OrgLogo);

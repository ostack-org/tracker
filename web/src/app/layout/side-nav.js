// @ts-check
// The sidebar: your work, projects, initiatives, memory and your spaces.
// Emits new-space.
//   <side-nav org="acme">
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { sideNavLink } from './side-nav-link.js';
import './side-nav-spaces.js';

class SideNav extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add(
      ...'flex h-full w-64 shrink-0 flex-col overflow-y-auto border-r border-border bg-nav px-2 py-3 text-sm text-subtle'.split(
        ' ',
      ),
    );
    this.setAttribute('role', 'navigation');
    this.setAttribute('aria-label', 'Main');
    const org = this.props.org.peek();
    const link = (/** @type {string} */ to, /** @type {string} */ icon, /** @type {string} */ label, exact = false) =>
      sideNavLink({ to, exact }, html`<ui-icon name=${icon} size="18"></ui-icon> ${label}`);

    return html`${link(`/${org}`, 'circle-user', 'For you', true)} ${link(`/${org}/projects`, 'box', 'Projects')}
      ${link(`/${org}/initiatives`, 'target', 'Initiatives')} ${link(`/${org}/memory`, 'brain', 'Memory')}
      <side-nav-spaces org=${org} @new-space=${() => this.emit('new-space')}></side-nav-spaces>`;
  }
}
define('side-nav', SideNav);

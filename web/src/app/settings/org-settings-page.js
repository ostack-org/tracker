// @ts-check
// The organization's settings: its own (general, members) and the templates
// every space's work starts from.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '@/presentation/identity/index.js';
import '@/presentation/issues/index.js';

const extra = [
  { key: 'general', label: 'General' },
  { key: 'members', label: 'Members' },
];

class OrgSettingsPage extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('block');
    const org = this.props.org.peek();
    /** @param {string} key */
    const section = (key) =>
      key === 'general'
        ? html`<org-general-section org=${org}></org-general-section>`
        : html`<org-members-section org=${org}></org-members-section>`;
    return html`<work-settings org=${org} .extra=${extra} .section=${section}></work-settings>`;
  }
}
define('org-settings-page', OrgSettingsPage);

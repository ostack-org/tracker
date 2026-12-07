// @ts-check
// A space's settings: its own (general, members) and how its work is set up.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '@/presentation/issues/index.js';
import '@/presentation/spaces/index.js';

const extra = [
  { key: 'general', label: 'General' },
  { key: 'members', label: 'Members' },
];

class SpaceSettingsPage extends Component {
  static props = { org: '', space: '' };

  setup() {
    this.classList.add('block');
    const { org, space } = this.props;
    /** @param {string} key */
    const section = (key) =>
      key === 'general'
        ? html`<space-general-section org=${org} space=${space}></space-general-section>`
        : html`<space-members-section org=${org} space=${space}></space-members-section>`;
    return html`<work-settings org=${org} space=${space} .extra=${extra} .section=${section}></work-settings>`;
  }
}
define('space-settings-page', SpaceSettingsPage);

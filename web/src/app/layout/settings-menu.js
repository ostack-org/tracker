// @ts-check
// Organization settings and the theme.
//   <settings-menu org="acme">
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { btn, menuItem, SYSTEM, useTheme } from '@ostack/ui/index.js';

class SettingsMenu extends Component {
  static props = { org: '' };

  setup() {
    this.classList.add('contents');
    const { preference, themes } = useTheme();
    const choices = [...themes, { id: SYSTEM, label: 'Match system', icon: 'monitor' }];

    return html`<ui-popover
      align="end"
      .width=${220}
      .trigger=${() =>
        html`<button type="button" class=${btn({ variant: 'subtle', icon: true })} aria-label="Settings">
          <ui-icon name="settings" size="18"></ui-icon>
        </button>`}
      .content=${() => html`${menuItem(
          { href: `/${this.props.org()}/settings`, close: true },
          html`<ui-icon name="settings" size="16"></ui-icon> Organization settings`,
        )}
        <div class="menu-heading">Theme</div>
        ${choices.map((t) =>
          menuItem(
            { selected: () => preference() === t.id, check: true, close: true, onClick: () => preference.set(t.id) },
            html`<ui-icon name=${t.icon} size="16"></ui-icon> <span class="flex-1">${t.label}</span>`,
          ),
        )}`}
    ></ui-popover>`;
  }
}
define('settings-menu', SettingsMenu);

// @ts-check
// A person's initials on a colour that stays theirs; a silhouette for nobody.
//   <ui-avatar .person=${p} size="20">
import { Component, define, effect, html } from '../../reactive/index.js';
import { pickColor, tokenColors } from '../../lib/colors.js';
import '../icons/ui-icon.js';

const palette = tokenColors('blue', 'purple', 'green', 'orange', 'cyan', 'pink', 'teal', 'red', 'yellow');

/** @param {string} name */
const initialsOf = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export class UiAvatar extends Component {
  static props = {
    /** @type {import('../../domain/person.js').Person | null | undefined} */
    person: null,
    size: 24,
  };

  setup() {
    this.classList.add('inline-flex', 'shrink-0', 'select-none', 'items-center', 'justify-center', 'rounded-full');
    effect(() => {
      const p = this.props.person();
      const size = this.props.size();
      this.title = p ? p.display_name : 'Unassigned';
      this.setAttribute('role', 'img');
      this.setAttribute('aria-label', p ? p.display_name : 'Unassigned');
      this.classList.toggle('avatar', !!p);
      this.classList.toggle('bg-chip', !p);
      this.classList.toggle('text-subtle', !p);
      Object.assign(this.style, {
        width: `${size}px`,
        height: `${size}px`,
        fontSize: p ? `${Math.max(9, Math.round(size * 0.4))}px` : '',
        background: p ? `color-mix(in srgb, ${pickColor(p.id, palette, 7)} var(--avatar-keep), black)` : '',
      });
    });
    return html`${() => {
      const p = this.props.person();
      return p
        ? initialsOf(p.display_name || '?')
        : html`<ui-icon name="user" size=${Math.round(this.props.size() * 0.62)} stroke="2.2"></ui-icon>`;
    }}`;
  }
}
define('ui-avatar', UiAvatar);

// @ts-check
// An avatar beside the person's name, or a placeholder for nobody. It sits in
// its parent's flex row, as the avatar and the name do on their own.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import './ui-avatar.js';

export class UiPersonName extends Component {
  static props = {
    /** @type {import('../lib/person.js').Person | null | undefined} */
    person: null,
    size: 24,
    empty: 'Unassigned',
    emptyClass: 'text-subtlest',
  };

  setup() {
    this.classList.add('contents');
    return html`<ui-avatar .person=${this.props.person} .size=${this.props.size}></ui-avatar
      ><span class=${() => (this.props.person() ? 'truncate' : `truncate ${this.props.emptyClass()}`)}
        >${() => this.props.person()?.display_name ?? this.props.empty()}</span
      >`;
  }
}
define('ui-person-name', UiPersonName);

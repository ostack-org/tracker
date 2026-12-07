// @ts-check
// <ui-save-state state="saving">: where an autosave stands ('', saving, saved
// or error). Children with slot="error" say what to do about a failure.
import { Component, define, effect, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

/** @typedef {'' | 'saving' | 'saved' | 'error'} SaveState */

export class UiSaveState extends Component {
  static props = { state: /** @type {SaveState} */ ('') };

  setup() {
    this.classList.add('flex', 'items-center', 'gap-1');
    this.setAttribute('aria-live', 'polite');
    effect(() => this.classList.toggle('text-danger', this.props.state() === 'error'));
    const error = this.hasSlot('error') ? this.slot('error') : 'Couldn’t save.';
    return html`${() => {
      switch (this.props.state()) {
        case 'saving':
          return 'Saving…';
        case 'saved':
          return html`<ui-icon name="check" size="12" stroke="2.5"></ui-icon> Saved`;
        case 'error':
          return error;
        default:
          return null;
      }
    }}`;
  }
}
define('ui-save-state', UiSaveState);

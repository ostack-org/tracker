// @ts-check
// Adds a move between two statuses picked from lists, the keyboard-friendly
// way to what dragging between statuses on the canvas does. Emits add with
// { from, to }; from is null for any status.
import { Component, define, each, html, signal } from '@ostack/core/reactive/index.js';
import { btn, typed } from '@ostack/ui/index.js';

class AddTransitionMenu extends Component {
  static props = {
    /** @type {{ id: string, name: string }[]} */
    statuses: [],
    /** The selected status, offered as where the move starts. @type {string | null} */
    selected: null,
  };

  setup() {
    const { statuses, selected } = this.props;
    /** '' stands for any status. */
    const from = signal('');
    const to = signal('');
    const opened = () => {
      from.set(selected.peek() ?? '');
      to.set(statuses.peek().find((s) => s.id !== from.peek())?.id ?? '');
    };
    /** @param {() => void} close @param {SubmitEvent} e */
    const add = (close, e) => {
      e.preventDefault();
      if (!to.peek() || from.peek() === to.peek()) return;
      this.emit('add', { from: from.peek() || null, to: to.peek() });
      close();
    };

    return html`<ui-popover
      .width=${280}
      @open=${opened}
      .trigger=${() => html`<button type="button" class="wf-dock-button" aria-label="Add a transition">
        <ui-icon name="spline" size="14" class="text-subtle"></ui-icon> Transition
      </button>`}
      .content=${(/** @type {() => void} */ close) => html`<form class="grid gap-3 p-3" @submit=${(/** @type {SubmitEvent} */ e) => add(close, e)}>
        <p class="text-xs font-semibold text-subtle">Let work move</p>
        <ui-field label="From">
          <select class="input" @change=${typed(from)}>
            <option value="" ?selected=${() => from() === ''}>Any status</option>
            ${each(
              statuses,
              (s) => s.id,
              (s) => html`<option value=${s.id} ?selected=${() => from() === s.id}>${s.name}</option>`,
            )}
          </select>
        </ui-field>
        <ui-field label="To">
          <select class="input" @change=${typed(to)}>
            ${each(
              statuses,
              (s) => s.id,
              (s) => html`<option value=${s.id} ?selected=${() => to() === s.id} .disabled=${() => s.id === from()}>${s.name}</option>`,
            )}
          </select>
        </ui-field>
        <button type="submit" class=${btn({ variant: 'primary', size: 'sm' })} .disabled=${() => !to() || from() === to()}>
          Add transition
        </button>
        <p class="text-xs text-subtlest">Or drag from one status's edge to another.</p>
      </form>`}
    ></ui-popover>`;
  }
}
define('add-transition-menu', AddTransitionMenu);

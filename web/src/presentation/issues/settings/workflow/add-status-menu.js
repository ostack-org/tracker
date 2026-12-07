// @ts-check
// Puts a status of one category on the workflow: one that exists already,
// or a new one under the typed name. Emits add (an id) or create (a name).
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { autofocus, boldTone, menuItem, typed } from '@ostack/ui/index.js';

class AddStatusMenu extends Component {
  static props = {
    label: '',
    tone: /** @type {import('@ostack/ui/index.js').Tone} */ ('todo'),
    /** Statuses of the category not on the workflow yet. @type {{ id: string, name: string }[]} */
    options: [],
    /** Every status name in the scope, to tell a new name from an existing one. @type {string[]} */
    taken: [],
  };

  setup() {
    const { label, tone, options, taken } = this.props;
    const query = signal('');
    const shown = computed(() => options().filter((o) => o.name.toLowerCase().includes(query().trim().toLowerCase())));
    const creatable = computed(() => {
      const q = query().trim().toLowerCase();
      return q !== '' && !taken().some((n) => n.toLowerCase() === q);
    });
    /** @param {() => void} close @param {string} id */
    const pick = (close, id) => {
      this.emit('add', id);
      query.set('');
      close();
    };
    /** @param {() => void} close */
    const create = (close) => {
      if (!creatable.peek()) return;
      this.emit('create', query.peek().trim());
      query.set('');
      close();
    };

    return html`<ui-popover
      .width=${260}
      .trigger=${() => html`<button type="button" class="wf-dock-button" aria-label=${() => `Add a ${label()} status`}>
        <ui-icon name="plus" size="14" class="text-subtle"></ui-icon>
        <span class="size-2 rounded-full" style=${() => ({ background: boldTone(tone()).background })}></span>
        ${label}
      </button>`}
      .content=${(/** @type {() => void} */ close) => html`<p class="px-2.5 pt-1.5 text-xs font-semibold text-subtle">
          Add a ${label} status
        </p>
        <div class="p-1">
          <input
            class="input"
            placeholder="Find or name a new status"
            aria-label="Status name"
            maxlength="60"
            .value=${query}
            @input=${typed(query)}
            @keydown=${(/** @type {KeyboardEvent} */ e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (shown.peek().length === 1) pick(close, shown.peek()[0].id);
              else create(close);
            }}
            ref=${autofocus}
          />
        </div>
        ${each(
          shown,
          (o) => o.id,
          (o) => menuItem({ onClick: () => pick(close, o.id) }, o.name),
        )}
        ${when(creatable, () =>
          menuItem(
            { onClick: () => create(close) },
            html`<ui-icon name="plus" size="14" class="text-subtle"></ui-icon> Create “${() => query().trim()}”`,
          ),
        )}
        ${when(
          () => !shown().length && !creatable(),
          () => html`<p class="px-2.5 py-1.5 text-sm text-subtlest">Every status here is on the workflow. Type a name to create one.</p>`,
        )}`}
    ></ui-popover>`;
  }
}
define('add-status-menu', AddStatusMenu);

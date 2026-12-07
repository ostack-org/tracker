// @ts-check
// What cards show under the title, in order. Edits the list it is given
// (a signal) in place of its owner.
//   <card-fields-tab .fields=${signal} .options=${…}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { MAX_CARD_FIELDS, swap } from '@/domain/boards/settingsDraft.js';

class CardFieldsTab extends Component {
  static props = {
    fields: /** @type {import('@ostack/core/reactive/signals.js').Signal<string[]> | null} */ (null),
    options: /** @type {{ key: string, name: string }[]} */ ([]),
  };

  setup() {
    this.classList.add('block', 'space-y-4');
    const fields = /** @type {import('@ostack/core/reactive/signals.js').Signal<string[]>} */ (this.props.fields.peek());
    const { options } = this.props;
    const nameOf = (/** @type {string} */ key) => options().find((o) => o.key === key)?.name ?? 'Removed field';
    const remaining = computed(() => options().filter((o) => !fields().includes(o.key)));
    /** @param {(list: string[]) => void} change */
    const edit = (change) => {
      const next = [...fields.peek()];
      change(next);
      fields.set(next);
    };
    const small = btn({ variant: 'subtle', icon: true, compact: true });

    return html`<p class="text-sm text-subtle">
        Pick what each card shows under its title, in order. Type, key, title and assignee always show.
      </p>
      <div class="flex flex-col gap-1">
        ${each(
          fields,
          (k) => k,
          (k) => html`<div class="flex items-center gap-2 rounded-md border border-border px-3 py-2">
            <span class="flex-1 text-sm">${() => nameOf(k)}</span>
            <button type="button" class=${small} .disabled=${() => fields()[0] === k} aria-label="Move up" @click=${() => edit((l) => swap(l, l.indexOf(k), l.indexOf(k) - 1))}>
              <ui-icon name="arrow-up" size="14"></ui-icon>
            </button>
            <button type="button" class=${small} .disabled=${() => fields()[fields().length - 1] === k} aria-label="Move down" @click=${() => edit((l) => swap(l, l.indexOf(k), l.indexOf(k) + 1))}>
              <ui-icon name="arrow-down" size="14"></ui-icon>
            </button>
            <button type="button" class=${small} aria-label=${() => `Remove ${nameOf(k)}`} @click=${() => edit((l) => l.splice(l.indexOf(k), 1))}>
              <ui-icon name="x" size="14"></ui-icon>
            </button>
          </div>`,
        )}
        ${when(() => !fields().length, () => html`<p class="text-sm text-subtlest">Cards show only the title.</p>`)}
      </div>
      <ui-popover
        .width=${240}
        .trigger=${() => html`<button type="button" class=${btn()} .disabled=${() => fields().length >= MAX_CARD_FIELDS}>
          <ui-icon name="plus" size="16"></ui-icon> Add field
        </button>`}
        .content=${(/** @type {() => void} */ close) => html`${each(
            remaining,
            (o) => o.key,
            (o) => menuItem({ onClick: () => (close(), edit((l) => l.push(o.key))) }, o.name),
          )}${when(() => !remaining().length, () => html`<p class="px-3 py-1.5 text-sm text-subtlest">Every field is on the card</p>`)}`}
      ></ui-popover>`;
  }
}
define('card-fields-tab', CardFieldsTab);

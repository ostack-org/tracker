// @ts-check
// The order, visibility and required marks of a work item's optional fields.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import { canRequire, fieldTypeNames, layoutKeys } from '@/domain/issues/fields.js';
import { useSettings } from './context.js';

class LayoutSection extends Component {
  setup() {
    this.classList.add('mb-10', 'block');
    const settings = useSettings(this);
    const { layout, canWrite, space } = settings;
    const items = computed(() => layout.data()?.items ?? []);
    /** @param {string} id */
    const fieldById = (id) => layout.data()?.fields.find((f) => f.id === id);
    /** @param {string} k */
    const itemName = (k) => /** @type {Record<string, string>} */ (layoutKeys)[k] ?? fieldById(k)?.name ?? k;
    /** @param {string} k */
    const typeName = (k) => {
      const f = fieldById(k);
      return f ? fieldTypeNames[f.type] : 'Built-in';
    };
    /** @param {number} i @param {number} by */
    function move(i, by) {
      const next = items.peek().map((x) => ({ ...x }));
      const t = /** @type {typeof next[number]} */ (next[i]);
      next[i] = /** @type {typeof next[number]} */ (next[i + by]);
      next[i + by] = t;
      settings.saveLayout(next);
    }
    // A hidden field can't be required, since nobody could fill it in.
    /** @param {number} i */
    const toggle = (i) =>
      settings.saveLayout(items.peek().map((x, n) => (n === i ? { ...x, hidden: !x.hidden, required: false } : x)));
    /** @param {number} i */
    const toggleRequired = (i) =>
      settings.saveLayout(items.peek().map((x, n) => (n === i ? { ...x, required: !x.required } : x)));
    async function reset() {
      if (
        await askToConfirm({
          title: 'Use the organization’s layout again?',
          message: 'This space’s order and hidden fields are dropped.',
          action: 'Reset layout',
        })
      )
        settings.resetLayout();
    }
    const icon = btn({ variant: 'subtle', icon: true, compact: true });

    return html`<div class="mb-1 flex items-center gap-2">
        <h2 class="section-title">Work item layout</h2>
        ${when(
          () => space() && layout.data(),
          () => html`<span class=${() => `lozenge ${layout.data()?.custom ? 'bg-selected text-text' : 'bg-neutral text-subtle'}`}
            >${() => (layout.data()?.custom ? 'Customized' : 'From template')}</span
          >`,
        )}
        ${when(
          () => space() && canWrite() && layout.data()?.custom,
          () => html`<button type="button" class=${`${btn({ variant: 'subtle', size: 'sm' })} ml-auto`} @click=${reset}>
            <ui-icon name="rotate-ccw" size="14"></ui-icon> Reset to template
          </button>`,
        )}
      </div>
      <p class="mb-3 text-sm text-subtle">
        The order of a work item’s details. Hidden fields stay out of the details and the create form; their values are kept.
        Required fields must be filled to create a work item, by people and agents alike. Title, description, status and
        assignee always show.
      </p>
      <ol class="overflow-hidden rounded-lg border border-border rows">
        ${each(
          items,
          (it) => it.key,
          (it, i) => html`<li class=${`flex h-11 items-center gap-2 border-b border-border px-3 ${it.hidden ? 'bg-sunken' : ''}`}>
            <span class="w-5 text-xs text-subtlest">${i + 1}</span>
            <span class=${`flex-1 truncate text-sm ${it.hidden ? 'text-subtlest line-through' : 'text-text'}`}>${itemName(it.key)}</span>
            ${it.required ? html`<span class="lozenge bg-neutral text-subtle">Required</span>` : null}
            <span class="text-xs text-subtlest">${typeName(it.key)}</span>
            ${when(
              canWrite,
              () => html`<button
                  type="button"
                  class=${icon}
                  .disabled=${i === 0}
                  aria-label=${`Move ${itemName(it.key)} up`}
                  @click=${() => move(i, -1)}
                >
                  <ui-icon name="arrow-up" size="14"></ui-icon></button
                ><button
                  type="button"
                  class=${icon}
                  .disabled=${() => i === items().length - 1}
                  aria-label=${`Move ${itemName(it.key)} down`}
                  @click=${() => move(i, 1)}
                >
                  <ui-icon name="arrow-down" size="14"></ui-icon></button
                ><button
                  type="button"
                  class=${`${icon} ${it.required ? 'text-text' : ''}`}
                  .disabled=${!canRequire(it.key) || !!it.hidden}
                  aria-pressed=${String(!!it.required)}
                  aria-label=${`${it.required ? 'Make optional' : 'Require'} ${itemName(it.key)}`}
                  title=${canRequire(it.key) ? (it.required ? 'Make optional' : 'Require') : 'Can’t be required'}
                  @click=${() => toggleRequired(i)}
                >
                  <ui-icon name="asterisk" size="14"></ui-icon></button
                ><button
                  type="button"
                  class=${icon}
                  aria-label=${`${it.hidden ? 'Show' : 'Hide'} ${itemName(it.key)}`}
                  title=${it.hidden ? 'Show' : 'Hide'}
                  @click=${() => toggle(i)}
                >
                  <ui-icon name=${it.hidden ? 'eye-off' : 'eye'} size="14"></ui-icon>
                </button>`,
            )}
          </li>`,
        )}
      </ol>`;
  }
}
define('layout-section', LayoutSection);

// @ts-check
// How a number field is filled in: any number, or a step on a scale. Emits
// pick with the scale's key, and update with the steps when one is added or
// removed; edits to a step change the objects of .options in place.
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { scales } from '@/domain/issues/scales.js';

class ScaleEditor extends Component {
  static props = {
    scale: 'free',
    options: /** @type {import('@/domain/issues/types.js').FieldOption[]} */ ([]),
    existing: false,
    error: '',
  };

  setup() {
    this.classList.add('block');
    const { scale, options, existing, error } = this.props;
    const custom = () => scale() === 'custom';
    return html`<span class="field-label">Values</span>
      <select
        class="input"
        aria-label="Scale"
        @change=${(/** @type {Event} */ e) => this.emit('pick', /** @type {HTMLSelectElement} */ (e.target).value)}
      >
        <option value="free" ?selected=${() => scale() === 'free'}>Any number</option>
        ${scales.map(
          (sc) => html`<option value=${sc.key} ?selected=${() => scale() === sc.key}>
            ${sc.label} (${sc.steps.map((st) => st.name).join(', ')})
          </option>`,
        )}
        <option value="custom" ?selected=${custom}>Custom scale</option>
      </select>
      ${when(
        custom,
        () => html`<div class="mt-2 flex flex-col gap-1">
          <div class="grid grid-cols-[1fr_6rem_1.75rem] gap-2 text-xs text-subtlest"><span>Label</span><span>Counts as</span></div>
          ${each(
            options,
            (o) => o,
            (o, n) => html`<div class="grid grid-cols-[1fr_6rem_1.75rem] items-center gap-2">
              <input
                class="input input-sm"
                maxlength="60"
                aria-label=${`Step ${n + 1} label`}
                .value=${o.name}
                @input=${(/** @type {Event} */ e) => (o.name = /** @type {HTMLInputElement} */ (e.target).value)}
              />
              <input
                type="number"
                step="any"
                class="input input-sm"
                aria-label=${`Step ${n + 1} value`}
                .value=${o.value ?? ''}
                @input=${(/** @type {Event} */ e) => {
                  const v = /** @type {HTMLInputElement} */ (e.target).value;
                  o.value = v === '' ? undefined : Number(v);
                }}
              />
              <button
                type="button"
                class=${btn({ variant: 'subtle', icon: true, compact: true })}
                aria-label=${`Remove ${o.name}`}
                @click=${() => this.emit('update', options.peek().filter((x) => x !== o))}
              >
                <ui-icon name="x" size="14"></ui-icon>
              </button>
            </div>`,
          )}
          <button
            type="button"
            class=${`${btn({ variant: 'subtle', size: 'sm' })} self-start`}
            @click=${() => this.emit('update', [...options.peek(), { id: '', name: '', value: undefined }])}
          >
            <ui-icon name="plus" size="14"></ui-icon> Add step
          </button>
        </div>`,
        () =>
          html`${when(
            () => scale() !== 'free',
            () => html`<div class="mt-2 flex flex-wrap gap-1">
              ${each(
                options,
                (o) => o,
                (o) =>
                  html`<span class="chip">${o.name}${o.name !== String(o.value) ? html`<span class="text-subtlest">&nbsp;= ${o.value}</span>` : null}</span>`,
              )}
            </div>`,
          )}`,
      )}
      <p class="mt-1 text-xs text-subtlest">
        ${() =>
          (scale() === 'free'
            ? 'People type any number.'
            : 'People pick from a dropdown. Each step counts as its number in totals.') +
          (existing() && scale() !== 'free' ? ' Values that aren’t on the new scale are cleared.' : '')}
      </p>
      ${when(error, () => html`<p class="mt-1 error-text" role="alert">${error}</p>`)}`;
  }
}
define('scale-editor', ScaleEditor);

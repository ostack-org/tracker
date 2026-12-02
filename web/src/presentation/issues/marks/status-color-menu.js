// @ts-check
// A status pill that opens a palette to recolour the status. The first swatch
// goes back to the category's colour. Emits pick with the colour or null.
//   <status-color-menu name="Done" category="done" .color=${…} @pick=${…}>
import { Component, define, each, html, when } from '@/shared/reactive/index.js';
import { boldTone } from '@/shared/ui/index.js';
import { paletteColors } from '@/shared/domain/palette.js';
import { categoryLabels, categoryTone } from '@/domain/issues/status.js';
import './status-pill.js';

/** @param {string} c */
const label = (c) => c.charAt(0).toUpperCase() + c.slice(1);
/** @type {(import('@/shared/domain/palette.js').PaletteColor | null)[]} */
const choices = [null, ...paletteColors];

export class StatusColorMenu extends Component {
  static props = {
    name: '',
    category: /** @type {import('@/domain/issues/types.js').Category} */ ('todo'),
    color: /** @type {import('@/shared/domain/palette.js').PaletteColor | null} */ (null),
    disabled: false,
  };

  setup() {
    this.classList.add('inline-flex');
    const { name, category, color, disabled } = this.props;
    /** @param {import('@/shared/domain/palette.js').PaletteColor | null} c @param {() => void} close */
    const pick = (c, close) => {
      close();
      if (c !== (color.peek() ?? null)) this.emit('pick', c);
    };
    const pill = () => html`<status-pill name=${name} category=${category} .color=${color}></status-pill>`;

    return html`${when(
      disabled,
      pill,
      () => html`<ui-popover
        .width=${196}
        .trigger=${(/** @type {() => boolean} */ open) =>
          html`<button
            type="button"
            class="cursor-pointer rounded-md hover:brightness-110"
            aria-expanded=${() => String(open())}
            aria-label=${() => `${name()} colour`}
            title=${() => `Change the colour of ${name()}`}
          >
            ${pill()}
          </button>`}
        .content=${(/** @type {() => void} */ close) => html`<p class="px-3 pb-1 pt-1.5 text-xs font-medium text-subtlest">Colour</p>
          <div class="grid grid-cols-6 gap-1.5 px-3 pb-2" role="listbox" aria-label=${() => `${name()} colour`}>
            ${choices.map(
              (c) =>
                html`<button
                  type="button"
                  role="option"
                  aria-selected=${() => String((color() ?? null) === c)}
                  title=${() => (c ? label(c) : `${categoryLabels[category()]} (default)`)}
                  class="grid size-6 cursor-pointer place-items-center rounded-full ring-offset-2 ring-offset-overlay transition hover:scale-110 focus-visible:ring-2 focus-visible:ring-focus"
                  style=${() => boldTone(c ?? categoryTone(category()))}
                  @click=${() => pick(c, close)}
                >
                  ${() => ((color() ?? null) === c ? html`<ui-icon name="check" size="13" stroke="3"></ui-icon>` : null)}
                </button>`,
            )}
          </div>
          <p class="border-t border-border px-3 pb-1 pt-1.5 text-xs text-subtlest">Shows wherever this status does.</p>`}
      ></ui-popover>`,
    )}`;
  }
}
define('status-color-menu', StatusColorMenu);

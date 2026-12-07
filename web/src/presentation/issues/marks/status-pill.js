// @ts-check
// A status pill: a dot and the name, in the status's colour or its category's.
//   <status-pill name="In progress" category="in_progress" .color=${null}>
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { statusTone } from '@/domain/issues/status.js';

export class StatusPill extends Component {
  static props = { name: '', category: '', color: /** @type {import('@ostack/ui/lib/palette.js').PaletteColor | null} */ (null) };

  setup() {
    this.classList.add('inline-flex');
    const { name, category, color } = this.props;
    const tone = computed(() => statusTone(category(), color()));
    return html`<ui-lozenge .tone=${tone} .dot=${true}>${name}</ui-lozenge>`;
  }
}
define('status-pill', StatusPill);

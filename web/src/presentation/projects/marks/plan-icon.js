// @ts-check
// A project or initiative mark: its icon in its colour on a soft tile.
//   <plan-icon icon="rocket" color="var(--c-blue)" size="20">
import { Component, attrs, computed, define, html } from '@ostack/core/reactive/index.js';
import { iconNames } from '@/domain/projects/plan.js';

class PlanIcon extends Component {
  static props = { icon: '', color: '', size: 20 };

  setup() {
    this.classList.add('inline-flex', 'shrink-0', 'items-center', 'justify-center', 'rounded-md');
    const { icon, color, size } = this.props;
    const glyph = computed(() => (iconNames.includes(icon()) ? icon() : 'box'));
    attrs(this, {
      style: () => ({
        width: `${size()}px`,
        height: `${size()}px`,
        background: `color-mix(in srgb, ${color()} 16%, transparent)`,
        color: color(),
      }),
    });
    return html`<ui-icon name=${glyph} size=${() => Math.round(size() * 0.62)} stroke="2.2"></ui-icon>`;
  }
}
define('plan-icon', PlanIcon);
export { PlanIcon };

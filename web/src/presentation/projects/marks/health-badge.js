// @ts-check
// Health as a lozenge: on track, at risk, off track.
//   <health-badge .health=${'on_track'} empty="–">
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { healthOf } from '@/domain/projects/plan.js';

class HealthBadge extends Component {
  static props = { health: /** @type {import('@/domain/projects/types.js').Health | null | undefined} */ (null), empty: '' };

  setup() {
    this.classList.add('contents');
    const h = computed(() => healthOf(this.props.health()));
    return html`${when(
      h,
      () => html`<ui-lozenge .tone=${computed(() => h()?.tone)} .dot=${true}>${() => h()?.label}</ui-lozenge>`,
      () => when(this.props.empty, () => html`<span class="text-sm text-subtlest">${this.props.empty}</span>`),
    )}`;
  }
}
define('health-badge', HealthBadge);

// @ts-check
// Done in green, started in amber, the rest grey.
//   <plan-progress .progress=${p} ?label=${true}>
import { Component, attrs, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { percent, share } from '@/domain/projects/plan.js';

class PlanProgress extends Component {
  static props = { progress: /** @type {import('@/domain/projects/types.js').Progress} */ ({ total: 0, started: 0, done: 0 }), label: true };

  setup() {
    this.classList.add('flex', 'items-center', 'gap-2');
    const { progress, label } = this.props;
    attrs(this, { title: () => `${progress().done} of ${progress().total} done, ${progress().started} in progress` });
    return html`<ui-progress-bar .done=${computed(() => share(progress().done, progress()))} .started=${computed(() => share(progress().started, progress()))}></ui-progress-bar>
      ${when(label, () => html`<span class="w-9 shrink-0 text-right text-xs tabular-nums text-subtle">${() => percent(progress())}%</span>`)}`;
  }
}
define('plan-progress', PlanProgress);

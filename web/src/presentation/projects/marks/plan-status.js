// @ts-check
// A project or initiative status: the bold dropdown button at the top of the
// details column, or a lozenge in lists. Toned like work item statuses.
// Emits change with the new status.
//   <plan-status status="planned" kind="project" variant="button" ?editable=${…}>
import { Component, attrs, computed, define, html } from '@ostack/core/reactive/index.js';
import { boldTone, menuItem } from '@ostack/ui/index.js';
import { initiativeStatuses, projectStatuses, statusLabel, statusTone } from '@/domain/projects/plan.js';

class PlanStatus extends Component {
  static props = {
    status: '',
    kind: /** @type {'project' | 'initiative'} */ ('project'),
    variant: /** @type {'button' | 'lozenge'} */ ('lozenge'),
    editable: false,
  };

  setup() {
    const { status, kind, variant, editable } = this.props;
    const tone = computed(() => statusTone(status()));
    const options = computed(() => (kind() === 'project' ? projectStatuses : initiativeStatuses));
    return html`${() => {
      if (variant() === 'button' && editable())
        return html`<ui-popover
          .width=${200}
          .trigger=${(/** @type {() => boolean} */ open) => html`<ui-status-button .tone=${tone} ?open=${open}>${() => statusLabel(status())}</ui-status-button>`}
          .content=${(/** @type {() => void} */ close) =>
            options().map((s) =>
              menuItem(
                { selected: () => status() === s.k, onClick: () => (close(), this.emit('change', s.k)) },
                html`<ui-lozenge tone=${statusTone(s.k)}>${s.label}</ui-lozenge>`,
              ),
            )}
        ></ui-popover>`;
      if (variant() === 'button')
        return html`<span class="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium" style=${() => boldTone(tone())}>${() => statusLabel(status())}</span>`;
      return html`<ui-lozenge .tone=${tone}>${() => statusLabel(status())}</ui-lozenge>`;
    }}`;
  }
}
define('plan-status', PlanStatus);
export { PlanStatus };

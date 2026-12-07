// @ts-check
// The work item's milestone within its project. Emits change with an id or null.
//   <milestone-field .issue=${i} ?editable=${…} .milestones=${list}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { shortDate } from '@/shared/lib/format.js';

class MilestoneField extends Component {
  static props = {
    issue: /** @type {import('@/domain/issues/types.js').Issue | null} */ (null),
    editable: false,
    milestones: /** @type {import('@/domain/projects/types.js').Milestone[]} */ ([]),
  };

  setup() {
    this.classList.add('contents');
    const { issue, editable, milestones } = this.props;
    const current = () => issue()?.milestone;
    const label = () => (current() ? html`<span>${current()?.name}</span>` : html`<span class="text-subtle">None</span>`);

    return html`<ui-property label="Milestone">
      ${when(
        editable,
        () => html`<ui-popover
          .width=${240}
          .trigger=${() => html`<button type="button" class="field-button">${label}</button>`}
          .content=${(/** @type {() => void} */ close) => html`${menuItem({ selected: () => !current(), onClick: () => (close(), this.emit('change', null)) }, 'None')}${each(
              milestones,
              (m) => m.id,
              (m) =>
                menuItem(
                  { selected: () => current()?.id === m.id, onClick: () => (close(), this.emit('change', m.id)) },
                  html`<span class="flex-1 truncate">${m.name}</span>${m.target_date ? html`<span class="text-xs text-subtlest">${shortDate(m.target_date)}</span>` : ''}`,
                ),
            )}${when(() => !milestones().length, () => html`<p class="px-3 py-2 text-subtlest">This project has no milestones</p>`)}`}
        ></ui-popover>`,
        () => html`<div class="py-1.5">${label}</div>`,
      )}
    </ui-property>`;
  }
}
define('milestone-field', MilestoneField);

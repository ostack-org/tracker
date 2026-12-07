// @ts-check
// A project's milestones: a foldable table with editing in place.
// Emits update (open or closed).
//   <milestones-section .milestones=${list} .editor=${e} ?can-write=${…} ?open=${…}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import { useMilestones } from '@/application/projects/useMilestones.js';
import { milestoneEditRow, milestoneRow } from './milestone-rows.js';

class MilestonesSection extends Component {
  static props = {
    milestones: /** @type {import('@/domain/projects/types.js').Milestone[]} */ ([]),
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
    open: true,
  };

  setup() {
    this.classList.add('mb-6', 'block');
    const { milestones, canWrite, open } = this.props;
    const model = useMilestones(/** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek()));
    const { editing, edit } = model;
    /** @param {import('@/domain/projects/types.js').Milestone} [m] */
    function start(m) {
      this.emit('update', true);
      edit(m);
    }
    const begin = start.bind(this);
    /** @param {import('@/domain/projects/types.js').Milestone} m */
    async function remove(m) {
      if (await askToConfirm({ title: `Delete the milestone “${m.name}”?`, message: 'Its work items stay in the project.', action: 'Delete', danger: true }))
        model.remove(m.id);
    }

    return html`<div class="mb-2 flex items-center gap-1">
        <ui-section-toggle .open=${open} @click=${() => this.emit('update', !open.peek())}>Milestones</ui-section-toggle>
        ${when(
          canWrite,
          () => html`<button type="button" class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} ml-auto w-6`} aria-label="Add milestone" title="Add milestone" @click=${() => begin()}>
            <ui-icon name="plus" size="16"></ui-icon>
          </button>`,
        )}
      </div>
      ${when(
        open,
        () => html`<div class="overflow-x-auto rounded-md border border-border">
          <table class="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr>
                <th class="table-head pl-3">Milestone</th>
                <th class="table-head w-40">Target date</th>
                <th class="table-head w-52">Progress</th>
                <th class="table-head w-20"></th>
              </tr>
            </thead>
            <tbody>
              ${each(
                milestones,
                (m) => m,
                (m) => html`${() => (editing() === m.id ? milestoneEditRow(model, false) : milestoneRow(m, canWrite(), { edit: () => begin(m), remove: () => remove(m) }))}`,
              )}
              ${() => (editing() === 'new' ? milestoneEditRow(model, true) : '')}
              ${when(
                () => !milestones().length && editing() !== 'new',
                () => html`<tr class="border-t border-border"><td colspan="4" class="px-3 py-4 text-center text-subtlest">No milestones. Break the project into checkpoints with target dates.</td></tr>`,
              )}
            </tbody>
          </table>
          ${when(
            () => canWrite() && editing() !== 'new',
            () => html`<button type="button" class="flex h-10 w-full items-center gap-2 border-t border-border px-3 text-sm text-subtle hover:bg-hover" @click=${() => begin()}>
              <ui-icon name="plus" size="16"></ui-icon> Add milestone
            </button>`,
          )}
        </div>`,
      )}`;
  }
}
define('milestones-section', MilestonesSection);

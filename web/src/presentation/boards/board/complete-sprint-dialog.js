// @ts-check
// Ends the active sprint, moving what is left to the backlog or a future sprint.
//   <complete-sprint-dialog .sprint=${s} .cards=${all} .completion=${model} @close=${…}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, typed } from '@ostack/ui/index.js';
import { errorMessage } from '@/shared/domain/errors.js';

class CompleteSprintDialog extends Component {
  static props = {
    sprint: /** @type {import('@/domain/boards/types.js').Sprint | null} */ (null),
    cards: /** @type {import('@/domain/issues/types.js').Card[]} */ ([]),
    completion: /** @type {ReturnType<typeof import('@/application/boards/useSprintCompletion.js').useSprintCompletion> | null} */ (null),
  };

  setup() {
    const { sprint, cards } = this.props;
    const c = /** @type {NonNullable<ReturnType<typeof this.props.completion.peek>>} */ (this.props.completion.peek());
    const unfinished = computed(() => cards().filter((x) => x.status.category !== 'done').length);
    const finished = computed(() => cards().length - unfinished());
    const plural = (/** @type {number} */ n) => (n === 1 ? '' : 's');

    return html`<ui-modal title=${`Complete ${sprint.peek()?.name ?? ''}`} size="sm" @close=${() => this.emit('close')}>
      <p class="mb-4 text-text">
        This sprint contains <b>${finished}</b> completed work item${() => plural(finished())} and
        <b>${unfinished}</b> open work item${() => plural(unfinished())}.
      </p>
      ${when(
        () => unfinished() > 0,
        () => html`<ui-field label="Move open work items to">
          <select class="input" @change=${typed(c.moveTo)}>
            <option value="backlog" ?selected=${() => c.moveTo() === 'backlog'}>Backlog</option>
            ${each(
              () => c.future.data() ?? [],
              (s) => s.id,
              (s) => html`<option value=${s.id} ?selected=${() => c.moveTo() === s.id}>${s.name}</option>`,
            )}
          </select>
        </ui-field>`,
      )}
      ${when(c.complete.error, () => html`<p class="mt-3 error-text" role="alert">${() => errorMessage(c.complete.error())}</p>`)}
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="button" class=${btn({ variant: 'primary' })} .disabled=${c.complete.pending} @click=${() => c.complete.mutate(undefined)}>
        Complete sprint
      </button>
    </ui-modal>`;
  }
}
define('complete-sprint-dialog', CompleteSprintDialog);

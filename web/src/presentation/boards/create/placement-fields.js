// @ts-check
// Where the new item goes: space, work type, board and sprint.
//   <placement-fields .model=${createWorkItem}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import '@/presentation/issues/index.js';
import '@/presentation/spaces/index.js';

class PlacementFields extends Component {
  static props = { model: /** @type {import('@/application/boards/useCreateWorkItem.js').CreateWorkItem | null} */ (null) };

  setup() {
    this.classList.add('grid', 'max-w-sm', 'gap-5');
    const { space, spaceOptions, config, form, set, placement } = /** @type {import('@/application/boards/useCreateWorkItem.js').CreateWorkItem} */ (this.props.model.peek());
    const { boardId, sprintId, boardOptions, sprints, takesSprint, hidden } = placement;
    const picked = computed(() => spaceOptions().find((s) => s.key === space()) ?? null);

    return html`<ui-field label="Space" required>
        <ui-icon-select .value=${space} @update=${(/** @type {CustomEvent<string>} */ e) => space.set(e.detail)}>
          <space-icon slot="icon" .space=${picked} size="18"></space-icon>
          ${each(
            spaceOptions,
            (s) => s.key,
            (s) => html`<option value=${s.key}>${s.name} (${s.key})</option>`,
          )}
        </ui-icon-select>
      </ui-field>
      <ui-field label="Work type" required>
        <ui-icon-select .value=${computed(() => form().type)} @update=${(/** @type {CustomEvent<string>} */ e) => set({ type: e.detail })}>
          <type-icon slot="icon" type=${() => form().type}></type-icon>
          ${each(
            () => config.data()?.issue_types ?? [],
            (t) => t.id,
            (t) => html`<option value=${t.name}>${t.name}</option>`,
          )}
        </ui-icon-select>
      </ui-field>
      <ui-field label="Board">
        <select
          class="input"
          @change=${(/** @type {Event} */ e) => (boardId.set(/** @type {HTMLSelectElement} */ (e.target).value), sprintId.set(''))}
        >
          <option value="" ?selected=${() => !boardId()}>No specific board</option>
          ${each(
            boardOptions,
            (b) => b.id,
            (b) => html`<option value=${b.id} ?selected=${() => boardId() === b.id}>${b.name}</option>`,
          )}
        </select>
        ${when(hidden, () => html`<span class="mt-1 block text-xs text-[var(--warning)]">${hidden}</span>`)}
      </ui-field>
      ${when(
        takesSprint,
        () => html`<ui-field label="Sprint">
          <select class="input" @change=${(/** @type {Event} */ e) => sprintId.set(/** @type {HTMLSelectElement} */ (e.target).value)}>
            <option value="" ?selected=${() => !sprintId()}>Backlog (no sprint)</option>
            ${each(
              () => sprints.data() ?? [],
              (s) => s.id,
              (s) => html`<option value=${s.id} ?selected=${() => sprintId() === s.id}>${s.name}${s.state === 'active' ? ' (active)' : ''}</option>`,
            )}
          </select>
        </ui-field>`,
      )}`;
  }
}
define('placement-fields', PlacementFields);

// @ts-check
// Inline create at the bottom of a list: a type and a summary.
import { html, each } from '@ostack/core/reactive/index.js';
import { autofocus } from '@ostack/ui/index.js';
import { quickTypes } from '@/application/boards/useQuickAdd.js';
import '@/presentation/issues/index.js';

/**
 * @param {string} list
 * @param {import('./context.js').BacklogContext} ctx
 */
export function quickAddForm(list, ctx) {
  const { quick } = ctx;
  return html`<form
    class="mt-1 flex items-center gap-2 rounded-md border-2 border-focus bg-surface px-2"
    @submit=${(/** @type {Event} */ e) => (e.preventDefault(), quick.submit(list))}
  >
    <select
      class="h-9 bg-transparent text-sm text-text outline-none"
      aria-label="Work type"
      @change=${(/** @type {Event} */ e) => quick.type.set(/** @type {HTMLSelectElement} */ (e.target).value)}
    >
      ${quickTypes.map((t) => html`<option ?selected=${() => quick.type() === t}>${t}</option>`)}
    </select>
    <type-icon type=${quick.type}></type-icon>
    <input
      class="h-9 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-subtlest"
      placeholder="What needs to be done?"
      maxlength="255"
      .value=${quick.title}
      @input=${(/** @type {Event} */ e) => quick.title.set(/** @type {HTMLInputElement} */ (e.target).value)}
      @keydown=${(/** @type {KeyboardEvent} */ e) => e.key === 'Escape' && quick.close()}
      @blur=${() => quick.leave()}
      ref=${autofocus}
    />
  </form>`;
}

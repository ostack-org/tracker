// @ts-check
// The milestone table's rows: one to read, and one to edit in place.
import { html } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { shortDate } from '@/shared/lib/format.js';
import '../marks/plan-progress.js';

/**
 * @param {import('@/domain/projects/types.js').Milestone} m
 * @param {boolean} editable
 * @param {{ edit: () => void, remove: () => void }} on
 */
export function milestoneRow(m, editable, on) {
  const small = `${btn({ variant: 'subtle', size: 'sm', icon: true })} opacity-0 focus:opacity-100 group-hover:opacity-100`;
  const complete = m.progress.total && m.progress.done === m.progress.total;
  return html`<tr class="group h-10 border-t border-border hover:bg-hover">
    <td class="pl-3 pr-2">
      <span class="flex items-center gap-2"
        ><ui-icon name="diamond" size="14" class="shrink-0 text-subtle" fill=${complete ? 'currentColor' : 'none'}></ui-icon
        ><span class="truncate text-text">${m.name}</span></span
      >
    </td>
    <td class=${`px-2 ${m.target_date ? 'text-text' : 'text-subtle'}`}>${m.target_date ? shortDate(m.target_date) : 'None'}</td>
    <td class="px-2"><plan-progress .progress=${m.progress}></plan-progress></td>
    <td class="px-2">
      ${editable
        ? html`<div class="flex justify-end gap-0.5">
            <button type="button" class=${small} aria-label=${`Edit ${m.name}`} @click=${on.edit}><ui-icon name="pencil" size="13"></ui-icon></button>
            <button type="button" class=${small} aria-label=${`Delete ${m.name}`} @click=${on.remove}><ui-icon name="trash2" size="13"></ui-icon></button>
          </div>`
        : ''}
    </td>
  </tr>`;
}

/**
 * @param {import('@/application/projects/useMilestones.js').Milestones} model
 * @param {boolean} adding
 */
export function milestoneEditRow(model, adding) {
  const { draft, save, cancel } = model;
  /** @param {'name' | 'target_date'} k */
  const on = (k) => (/** @type {Event} */ e) => draft.set({ ...draft.peek(), [k]: /** @type {HTMLInputElement} */ (e.target).value });
  return html`<tr class=${`h-10 border-t border-border ${adding ? '' : 'group hover:bg-hover'}`}>
    <td class="pl-3 pr-2">
      <input
        class="input"
        maxlength="100"
        placeholder=${adding ? 'Milestone name' : ''}
        aria-label="Milestone name"
        .value=${() => draft().name}
        @input=${on('name')}
        @keydown=${(/** @type {KeyboardEvent} */ e) => (e.key === 'Enter' ? save() : e.key === 'Escape' && cancel())}
        ref=${(/** @type {HTMLElement} */ el) => queueMicrotask(() => el.focus())}
      />
    </td>
    <td class="px-2"><input type="date" class="input" aria-label="Target date" .value=${() => draft().target_date} @input=${on('target_date')} /></td>
    <td></td>
    <td class="px-2">
      <div class="flex justify-end gap-0.5">
        <button type="button" class=${btn({ variant: 'primary', size: 'sm', icon: true })} aria-label=${adding ? 'Add milestone' : 'Save'} .disabled=${() => !draft().name.trim()} @click=${save}>
          <ui-icon name="check" size="14"></ui-icon>
        </button>
        <button type="button" class=${btn({ variant: 'subtle', size: 'sm', icon: true })} aria-label="Cancel" @click=${cancel}><ui-icon name="x" size="14"></ui-icon></button>
      </div>
    </td>
  </tr>`;
}

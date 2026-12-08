// @ts-check
// A child work item as a table row. Not an element: a <tr> can't live inside one.
import { computed, html, when } from '@ostack/core/reactive/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';
import '../marks/priority-icon.js';
import '../marks/status-select.js';
import '../marks/type-icon.js';

/**
 * @param {import('@/domain/issues/types.js').IssueSummary} child
 * @param {{
 *   work: import('@/application/issues/useWorkItem.js').WorkItemContext,
 *   rename: ReturnType<typeof import('@/application/issues/useChildRename.js').useChildRename>,
 *   focus: { key: string },
 * }} context
 */
export function childItemRow(child, { work, rename, focus }) {
  const done = child.status_category === 'done';
  const locked = computed(() => !work.canEdit());
  const renaming = computed(() => rename.editing() === child.key);
  const keyId = `child-key-${child.key}`;
  /** @param {KeyboardEvent} e */
  const keys = (e) => {
    if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
    // Esc must not reach the dialog, which would close.
    e.preventDefault();
    e.stopPropagation();
    focus.key = child.key;
    if (e.key === 'Enter') rename.save();
    else rename.cancel();
  };
  const field = () => html`<input
    class="input input-sm min-w-0 flex-1"
    maxlength="255"
    aria-labelledby=${keyId}
    .value=${rename.draft}
    ref=${autofocus}
    @input=${typed(rename.draft)}
    @keydown=${keys}
    @blur=${rename.save}
  />`;
  const title = () => html`<a href=${issueHref(child.key)} class="row-link truncate">${child.title}</a>${when(
      work.canEdit,
      () => html`<button
        type="button"
        class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} shrink-0 opacity-0 focus:opacity-100 group-hover:opacity-100`}
        aria-label=${`Edit summary of ${child.key}`}
        title="Edit summary"
        ref=${(/** @type {HTMLElement} */ el) => {
          if (focus.key === child.key) queueMicrotask(() => el.focus());
        }}
        @blur=${(/** @type {Event} */ e) => {
          const el = /** @type {HTMLElement} */ (e.target);
          // Forget the row once someone moves on, not when a refresh rebuilds it.
          queueMicrotask(() => el.isConnected && (focus.key = ''));
        }}
        @click=${() => rename.start(child)}
      >
        <ui-icon name="pencil" size="14"></ui-icon>
      </button>`,
    )}`;
  return html`<tr data-row class="group h-10 cursor-pointer border-b border-border last:border-0 hover:bg-hover">
    <td class="overflow-hidden pl-3 pr-2">
      <div class="flex min-w-0 items-center gap-2">
        <type-icon type=${child.type ?? 'Task'}></type-icon
        ><span id=${keyId} class=${`key shrink-0 text-subtlest ${done ? 'line-through' : ''}`}>${child.key}</span
        >${when(renaming, field, title)}
      </div>
    </td>
    <td class="overflow-hidden px-2"><priority-icon .priority=${child.priority ?? null}></priority-icon></td>
    <td class="overflow-hidden px-2">
      <div class="flex min-w-0 items-center gap-2"><ui-person-name .person=${child.assignee}></ui-person-name></div>
    </td>
    <td class="overflow-hidden px-2">
      <status-select
        org=${work.org()}
        issue-key=${child.key}
        name=${child.status ?? ''}
        category=${child.status_category ?? ''}
        .color=${child.status_color ?? null}
        .disabled=${locked}
        @error=${(/** @type {CustomEvent<string>} */ e) => work.error.set(e.detail)}
        @changed=${() => work.refresh()}
      ></status-select>
    </td>
  </tr>`;
}

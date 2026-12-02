// @ts-check
// A child work item as a table row. Not an element: a <tr> can't live inside one.
import { computed, html } from '@/shared/reactive/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import '@/shared/ui/index.js';
import '../marks/priority-icon.js';
import '../marks/status-select.js';
import '../marks/type-icon.js';

/**
 * @param {import('@/domain/issues/types.js').IssueSummary} child
 * @param {{ work: import('@/application/issues/useWorkItem.js').WorkItemContext, goTo: (key: string) => void }} dialog
 */
export function childItemRow(child, { work, goTo }) {
  const done = child.status_category === 'done';
  const locked = computed(() => !work.canEdit());
  return html`<tr
    class="h-10 cursor-pointer border-b border-border last:border-0 hover:bg-hover"
    @click=${() => goTo(child.key)}
  >
    <td class="pl-3 pr-2">
      <div class="flex min-w-0 items-center gap-2">
        <type-icon type=${child.type ?? 'Task'}></type-icon
        ><span class=${`key shrink-0 text-subtlest ${done ? 'line-through' : ''}`}>${child.key}</span
        ><a href=${issueHref(child.key)} class="row-link truncate" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${child.title}</a>
      </div>
    </td>
    <td class="px-2"><priority-icon .priority=${child.priority ?? null}></priority-icon></td>
    <td class="px-2">
      <div class="flex min-w-0 items-center gap-2"><ui-person-name .person=${child.assignee}></ui-person-name></div>
    </td>
    <td class="px-2" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>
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

// @ts-check
// A row of the work item table. Not an element: a <tr> can't live inside one.
import { html } from '@/shared/reactive/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import { shortDate } from '@/shared/lib/format.js';
import '@/shared/ui/index.js';
import '../marks/parent-chip.js';
import '../marks/priority-icon.js';
import '../marks/status-pill.js';
import '../marks/type-icon.js';

/**
 * @param {import('@/domain/issues/types.js').Card} card
 * @param {() => void} open
 */
export function issueTableRow(card, open) {
  const done = card.status.category === 'done';
  return html`<tr class="group h-11 cursor-pointer border-b border-border/60 hover:bg-hover" @click=${open}>
    <td class="pl-4 pr-3">
      <div class="flex items-center gap-2">
        <type-icon type=${card.type}></type-icon
        ><span class=${`key text-subtlest group-hover:text-subtle ${done ? 'line-through' : ''}`}>${card.key}</span>
      </div>
    </td>
    <td class="px-3">
      <div class="flex min-w-0 items-center gap-2">
        <a href=${issueHref(card.key)} class=${`row-link truncate ${done ? 'text-subtle' : ''}`} @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${card.title}</a>
        ${card.parent ? html`<parent-chip .parent=${card.parent} class="max-w-48 shrink-0"></parent-chip>` : null}
      </div>
    </td>
    <td class="px-3">
      <status-pill name=${card.status.name} category=${card.status.category} .color=${card.status.color ?? null}></status-pill>
    </td>
    <td class="px-3">
      <div class="flex items-center gap-2 text-subtle"><ui-person-name .person=${card.assignee} size="20"></ui-person-name></div>
    </td>
    <td class="px-3">
      ${card.priority
        ? html`<div class="flex items-center gap-1.5 text-subtle">
            <priority-icon priority=${card.priority} size="14"></priority-icon> ${card.priority}
          </div>`
        : null}
    </td>
    <td class="whitespace-nowrap px-3 text-subtle">${shortDate(card.updated_at)}</td>
  </tr>`;
}

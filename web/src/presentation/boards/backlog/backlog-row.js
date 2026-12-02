// @ts-check
// One line of the backlog: type, key, title, parent, status, priority, assignee.
import { html, when } from '@/shared/reactive/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import '@/presentation/issues/index.js';

/**
 * @param {import('@/domain/issues/types.js').Card} card
 * @param {string} org
 * @param {() => boolean} canEdit
 * @param {(message: string) => void} onError
 */
export function backlogRow(card, org, canEdit, onError) {
  const done = card.status.category === 'done';
  return html`<div class="flex h-10 cursor-pointer items-center gap-2 border-b border-border bg-surface px-3 text-sm last:border-b-0 hover:bg-hover">
    <type-icon type=${card.type}></type-icon>
    <span class=${`key w-16 shrink-0 text-subtlest ${done ? 'line-through' : ''}`}>${card.key}</span>
    <a href=${issueHref(card.key)} class=${`row-link min-w-0 truncate ${done ? 'text-subtle' : ''}`} @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${card.title}</a>
    <span class="flex-1"></span>
    ${card.parent ? html`<parent-chip .parent=${card.parent} class="max-w-40 shrink-0 max-sm:hidden"></parent-chip>` : ''}
    <div class="shrink-0" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>
      <status-select
        org=${org}
        issue-key=${card.key}
        name=${card.status.name}
        category=${card.status.category}
        .color=${card.status.color ?? null}
        .version=${card.version}
        .disabled=${() => !canEdit()}
        @error=${(/** @type {CustomEvent<string>} */ e) => onError(e.detail)}
      ></status-select>
    </div>
    <priority-icon priority=${card.priority} size="14" class="max-sm:hidden"></priority-icon>
    <ui-avatar .person=${card.assignee} size="20"></ui-avatar>
  </div>`;
}

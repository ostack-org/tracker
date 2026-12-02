// @ts-check
// A work item as a row of a short list: type, title, key and space, status.
import { html } from '@/shared/reactive/index.js';
import { issueHref } from '@/shared/composables/issueLink.js';
import { ago } from '@/shared/lib/format.js';
import '../marks/status-pill.js';
import '../marks/type-icon.js';

/**
 * @param {import('@/domain/issues/types.js').Card} card
 * @param {string} space
 * @param {() => void} open
 */
export function recentIssueRow(card, space, open) {
  return html`<li class="flex h-12 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-hover" @click=${open}>
    <type-icon type=${card.type}></type-icon>
    <div class="min-w-0 flex-1">
      <div class="truncate"><a href=${issueHref(card.key)} class="row-link" @click=${(/** @type {Event} */ e) => e.stopPropagation()}>${card.title}</a></div>
      <div class="truncate text-xs text-subtle"><span class="key">${card.key}</span> · ${space}</div>
    </div>
    <span class="shrink-0 text-xs text-subtle max-sm:hidden">Updated ${ago(card.updated_at)}</span>
    <status-pill name=${card.status.name} category=${card.status.category} .color=${card.status.color ?? null}></status-pill>
  </li>`;
}

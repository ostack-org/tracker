// @ts-check
// One entry of an item's activity: a comment, or a history entry.
import { html } from '@ostack/core/reactive/index.js';
import { agentKind } from '@ostack/ui/lib/agents.js';
import { ago, dateTime } from '@/shared/lib/format.js';
import { changedFieldName } from '@/domain/issues/activity.js';
import '@ostack/ui/index.js';

/**
 * @param {import('@/domain/issues/activity.js').Activity} entry
 * @param {boolean} own whether the signed-in person wrote the comment
 * @param {(id: string) => void} remove
 */
export function activityEntry(entry, own, remove) {
  const who = entry.kind === 'comment' ? entry.c.author : entry.h.actor;
  // Work a person's coding agent did shows as the agent's, on their behalf.
  const agentId = entry.kind === 'comment' ? entry.c.agent : entry.h.agent;
  const agent = agentId ? agentKind(agentId) : null;
  const changes = entry.kind === 'history' ? entry.h.changes : [];

  return html`<div class="group mb-5 flex gap-3">
    ${agent
      ? html`<span class="flex size-8 shrink-0 items-center justify-center"
          ><ui-agent-mark agent=${agent.id} size="22"></ui-agent-mark
        ></span>`
      : html`<ui-avatar .person=${who} size="32"></ui-avatar>`}
    <div class="min-w-0 flex-1">
      <div class="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm">
        <span class="font-semibold text-text">${agent ? agent.name : (who?.display_name ?? 'Automation')}</span>
        ${entry.kind === 'history'
          ? html`<span class="text-subtle">
              ${changes.length === 1
                ? html`changed the <b class="font-semibold">${changedFieldName(changes[0].field)}</b>`
                : html`made ${changes.length} changes`}
            </span>`
          : null}
        <span class="text-xs text-subtle" title=${dateTime(entry.at)}>${ago(entry.at)}</span>
        ${entry.kind === 'comment' && entry.c.visibility
          ? html`<ui-lozenge tone="prog">${entry.c.visibility.value}</ui-lozenge>`
          : null}
      </div>
      ${entry.kind === 'comment'
        ? html`<!-- Markdown, as people and agents write it, rendered like the description. -->
            <ui-markdown-editor class="py-0" .value=${entry.c.body} .editable=${false}></ui-markdown-editor>
            ${own
              ? html`<button
                  type="button"
                  class="mt-1 text-xs font-medium text-subtle hover:underline"
                  @click=${() => remove(entry.c.id)}
                >
                  Delete
                </button>`
              : null}`
        : html`<div class="space-y-1 text-sm">
            ${changes.map(
              (ch) => html`<div class="flex flex-wrap items-center gap-2">
                ${changes.length > 1
                  ? html`<span class="w-24 shrink-0 text-xs font-semibold text-subtle">${changedFieldName(ch.field)}</span>`
                  : null}
                <span class=${`text-subtle ${ch.from ? 'line-through' : ''}`}>${ch.from || 'None'}</span>
                <span class="text-subtlest">→</span>
                <span class="text-text">${ch.to || 'None'}</span>
              </div>`,
            )}
          </div>`}
    </div>
  </div>`;
}

// @ts-check
// One memory: what it says, where it applies, where it came from and who kept it.
// Emits edit, forget, tier (the new tier) and approve.
//   <memory-row org="acme" .memory=${m}>
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { ago, dateTime } from '@/shared/lib/format.js';
import { btn } from '@ostack/ui/index.js';
import { canBeCore, isCandidate, sourceDocuments, sourceRefs, whereLabel } from '@/domain/memory/memory.js';

class MemoryRow extends Component {
  static props = { org: '', memory: /** @type {import('@/domain/memory/types.js').Memory | null} */ (null) };

  setup() {
    this.classList.add('block');
    const { openIssue } = useIssueLink();
    const org = this.props.org.peek();
    const m = /** @type {import('@/domain/memory/types.js').Memory} */ (this.props.memory.peek());
    const icon = btn({ variant: 'subtle', compact: true, icon: true });
    const core = m.tier === 'core';

    const actions = isCandidate(m)
      ? html`<div class="flex shrink-0 items-start gap-1">
          ${m.can_approve
            ? html`<button type="button" class=${btn({ size: 'sm', variant: 'primary' })} @click=${() => this.emit('approve')}>
                  <ui-icon name="check" size="14"></ui-icon> Approve</button
                ><button type="button" class=${btn({ size: 'sm' })} @click=${() => this.emit('forget')}>
                  <ui-icon name="x" size="14"></ui-icon> Reject
                </button>`
            : null}
        </div>`
      : m.can_edit
        ? html`<div class="flex shrink-0 items-start gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
            ${canBeCore(m)
              ? html`<button
                  type="button"
                  class=${icon}
                  aria-label=${core ? 'Stop starting sessions with it' : 'Make core'}
                  title=${core ? 'Stop starting sessions with it' : 'Make core: every agent session starts with it'}
                  @click=${() => this.emit('tier', core ? 'archival' : 'core')}
                >
                  <ui-icon name=${core ? 'pin-off' : 'pin'} size="16"></ui-icon>
                </button>`
              : null}
            <button type="button" class=${icon} aria-label="Edit" @click=${() => this.emit('edit')}>
              <ui-icon name="pencil" size="16"></ui-icon>
            </button>
            <button type="button" class=${icon} aria-label="Forget" @click=${() => this.emit('forget')}>
              <ui-icon name="trash2" size="16"></ui-icon>
            </button>
          </div>`
        : null;

    return html`<li class="group flex gap-3 border-b border-border px-1 py-3">
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          ${core ? html`<ui-lozenge tone="prog">Core</ui-lozenge>` : null}
          <span class="font-medium text-text">${m.title}</span>
        </div>
        <p class="mt-1 whitespace-pre-line text-sm text-subtle">${m.body}</p>
        <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-subtlest">
          <ui-lozenge>${m.kind}</ui-lozenge>
          <ui-lozenge>${whereLabel(m)}</ui-lozenge>
          ${sourceRefs(m).map(
            (ref) => html`<button type="button" class="link" @click=${() => openIssue(String(ref))}>${ref}</button>`,
          )}
          ${sourceDocuments(m).map(
            (doc) => html`<a href=${`/${org}/spaces/${doc.space}/docs/${doc.id}`} class="link inline-flex items-center gap-1"
              ><ui-icon name="file-text" size="12"></ui-icon>${doc.title || 'Untitled'}</a
            >`,
          )}
          <span class="flex items-center gap-1">
            <ui-person-name .person=${m.author} size="16" empty="Someone"></ui-person-name>
            ${m.agent ? html`<span>with</span><ui-agent-mark agent=${m.agent} size="16"></ui-agent-mark>` : null}
          </span>
          <span title=${dateTime(m.created_at)}>${ago(m.created_at)}</span>
        </div>
      </div>
      ${actions}
    </li>`;
  }
}
define('memory-row', MemoryRow);

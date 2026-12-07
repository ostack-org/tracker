// @ts-check
// Remember something new, or edit a memory. Give it .memory (or none), .spaces,
// .busy and .error; it emits submit with the draft, and close.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';
import { draftOf, emptyDraft, memoryKinds, scopeLabels } from '@/domain/memory/memory.js';

const scopes = /** @type {import('@/domain/memory/types.js').MemoryScope[]} */ (['organization', 'space', 'user']);

class MemoryDialog extends Component {
  static props = {
    memory: /** @type {import('@/domain/memory/types.js').Memory | null} */ (null),
    spaces: /** @type {import('@/domain/spaces/types.js').Space[]} */ ([]),
    busy: false,
    error: '',
  };

  setup() {
    const { memory, spaces, busy, error } = this.props;
    const editing = memory.peek();
    const d = editing ? draftOf(editing) : emptyDraft();
    const title = signal(d.title);
    const body = signal(d.body);
    const kind = signal(String(d.kind));
    const scope = signal(String(d.scope));
    const space = signal(d.space);
    const tier = signal(String(d.tier));
    const sources = signal(d.sources);
    const submit = (/** @type {SubmitEvent} */ e) => {
      e.preventDefault();
      this.emit('submit', {
        title: title.peek(),
        body: body.peek(),
        kind: kind.peek(),
        tier: tier.peek(),
        scope: scope.peek(),
        space: space.peek() || spaces.peek()[0]?.key || '',
        sources: sources.peek(),
      });
    };
    const blocked = computed(() => busy() || !title().trim() || !body().trim());

    return html`<ui-modal title=${editing ? 'Edit memory' : 'Remember'} @close=${() => this.emit('close')}>
      <form id="memory-form" class="space-y-4" @submit=${submit}>
        <ui-field label="Title" required
          ><input
            class="input"
            required
            maxlength="120"
            placeholder="What was decided or learned"
            .value=${title}
            @input=${typed(title)}
            ref=${autofocus}
        /></ui-field>
        <ui-field label="Memory" required help="A few sentences, with why. Never secrets.">
          <textarea class="input" rows="6" required maxlength="4000" .value=${body} @input=${typed(body)}></textarea>
        </ui-field>
        <div class="flex flex-wrap gap-3">
          <ui-field label="Kind">
            <select class="input w-40" @change=${typed(kind)}>
              ${memoryKinds.map((k) => html`<option value=${k} ?selected=${k === kind.peek()}>${k}</option>`)}
            </select>
          </ui-field>
          ${editing
            ? null
            : html`<ui-field label="For">
                  <select class="input w-36" @change=${typed(scope)}>
                    ${scopes.map((s) => html`<option value=${s} ?selected=${s === scope.peek()}>${scopeLabels[s]}</option>`)}
                  </select>
                </ui-field>
                ${when(
                  () => scope() === 'space',
                  () => html`<ui-field label="Space">
                    <select class="input w-48" required @change=${typed(space)}>
                      ${each(
                        spaces,
                        (s) => s.key,
                        (s) => html`<option value=${s.key} ?selected=${() => space() === s.key}>${s.name}</option>`,
                      )}
                    </select>
                  </ui-field>`,
                )}`}
          ${editing?.scope === 'issue'
            ? null
            : html`<ui-field label="Tier" help="Core memory starts every agent session.">
                <select class="input w-36" @change=${typed(tier)}>
                  <option value="archival" ?selected=${tier.peek() === 'archival'}>Searched</option>
                  <option value="core" ?selected=${tier.peek() === 'core'}>Core</option>
                </select>
              </ui-field>`}
        </div>
        ${editing
          ? null
          : html`<ui-field label="Sources" help="Work item keys it comes from, like PAY-12, and documents as doc:<id>.">
              <input class="input" placeholder="PAY-12, PAY-15" .value=${sources} @input=${typed(sources)} />
            </ui-field>`}
        ${when(error, () => html`<p class="error-text" role="alert">${error}</p>`)}
      </form>
      <button slot="footer" type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
      <button slot="footer" type="submit" form="memory-form" class=${btn({ variant: 'primary' })} .disabled=${blocked}>
        ${editing ? 'Save' : 'Remember'}
      </button>
    </ui-modal>`;
  }
}
define('memory-dialog', MemoryDialog);

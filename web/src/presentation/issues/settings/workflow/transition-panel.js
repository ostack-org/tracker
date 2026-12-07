// @ts-check
// The selected transition: its name, where it goes from and to, and its rules.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, typed } from '@ostack/ui/index.js';
import '../transition-rules.js';

class TransitionPanel extends Component {
  static props = {
    editor: /** @type {import('@/application/issues/useWorkflowEditor.js').WorkflowEditor | null} */ (null),
    index: 0,
    statuses: /** @type {{ id: string, name: string }[]} */ ([]),
    readonly: false,
  };

  setup() {
    this.classList.add('block', 'h-full');
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { statuses, readonly } = this.props;
    const index = this.props.index.peek();
    const t = () => editor.draft().transitions[index];
    /** @param {string} id */
    const nameOf = (id) => statuses.peek().find((s) => s.id === id)?.name ?? 'Unknown status';
    const fromText = () => (t().from.length ? t().from.map(nameOf).join(', ') : 'Any status');
    const fromOptions = computed(() => statuses().filter((s) => s.id !== t().to).map((s) => ({ value: s.id, label: s.name })));
    /** A transition's only source can't be its target. */
    const targets = computed(() => statuses().filter((s) => !(t().from.length === 1 && t().from[0] === s.id)));
    const summary = () => `${t().from.length ? fromText() : 'Any status'} → ${nameOf(t().to)}`;

    return html`<div class="flex h-full flex-col">
      <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <div>
          <h2 class="section-title">Transition</h2>
          <p class="text-sm text-subtle">${summary}</p>
        </div>
        <ui-field label="Name">
          <input
            class="input"
            maxlength="60"
            placeholder="e.g. Start work"
            .disabled=${readonly}
            .value=${() => t().name}
            @input=${(/** @type {Event} */ e) => editor.edit((d) => (d.transitions[index].name = /** @type {HTMLInputElement} */ (e.target).value))}
          />
        </ui-field>
        <ui-field label="From" as="div">
          ${when(
            () => !readonly(),
            () => html`<ui-checkbox-menu
              .label=${computed(fromText)}
              .options=${fromOptions}
              .value=${computed(() => t().from)}
              @update=${(/** @type {CustomEvent} */ e) => editor.edit((d) => (d.transitions[index].from = e.detail))}
            ></ui-checkbox-menu>`,
            () => html`<p class="text-sm text-text">${fromText}</p>`,
          )}
          <p class="mt-1 text-xs text-subtlest">With none picked it is open from every status.</p>
        </ui-field>
        <ui-field label="To">
          <select
            class="input"
            .disabled=${readonly}
            @change=${(/** @type {Event} */ e) => editor.retarget(index, /** @type {HTMLSelectElement} */ (e.target).value)}
          >
            ${each(
              targets,
              (s) => s.id,
              (s) => html`<option value=${s.id} ?selected=${() => t().to === s.id}>${s.name}</option>`,
            )}
          </select>
        </ui-field>
        <div class="border-t border-border pt-5">
          <h3 class="eyebrow mb-3">Rules</h3>
          <transition-rules .editor=${editor} .index=${index} .disabled=${readonly}></transition-rules>
        </div>
      </div>
      ${when(
        () => !readonly(),
        () => html`<div class="border-t border-border p-4">
          <button type="button" class=${btn({ variant: 'danger', size: 'sm' })} @click=${() => editor.removeTransition(index)}>
            Delete transition
          </button>
        </div>`,
      )}
    </div>`;
  }
}
define('transition-panel', TransitionPanel);

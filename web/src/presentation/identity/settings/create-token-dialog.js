// @ts-check
// Name a new API token, pick what it may do and how long it lasts. Emits
// create with the token and close once it has left.
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { agentScopes, tokenLifetimes, tokenProblem, tokenScopes } from '@/domain/identity/apiTokens.js';
import { autofocus, btn } from '@ostack/ui/index.js';

class CreateTokenDialog extends Component {
  static props = { busy: false, error: '' };

  setup() {
    const draft = signal({ name: 'Claude Code', scopes: [...agentScopes], expires_in_days: 90 });
    const problem = computed(() => tokenProblem(draft()));
    /** @param {Partial<ReturnType<typeof draft>>} change */
    const set = (change) => draft.update((d) => ({ ...d, ...change }));
    /** @param {string} scope @param {boolean} on */
    const toggle = (scope, on) =>
      set({ scopes: on ? [...draft.peek().scopes, scope] : draft.peek().scopes.filter((s) => s !== scope) });
    /** @param {SubmitEvent} e */
    const submit = (e) => {
      e.preventDefault();
      if (!problem.peek()) this.emit('create', { ...draft.peek() });
    };

    return html`<ui-modal title="Create API token" @close=${() => this.emit('close')}>
      <form id="create-token" class="space-y-4" @submit=${submit}>
        <ui-field label="Name" required>
          <input
            class="input"
            maxlength="100"
            placeholder="e.g. Laptop, CI, Claude Code"
            .value=${() => draft().name}
            @input=${(/** @type {InputEvent} */ e) => set({ name: /** @type {HTMLInputElement} */ (e.target).value })}
            ref=${autofocus}
          />
        </ui-field>
        <ui-field label="Scopes" as="div">
          <div class="space-y-1">
            ${tokenScopes.map(
              (s) => html`<label class="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-hover">
                <input
                  type="checkbox"
                  class="mt-0.5"
                  .checked=${computed(() => draft().scopes.includes(s.value))}
                  @change=${(/** @type {Event} */ e) => toggle(s.value, /** @type {HTMLInputElement} */ (e.target).checked)}
                />
                <span class="min-w-0">
                  <span class="block text-sm text-text">${s.label}</span>
                  <span class="block text-xs text-subtlest"><code class="font-mono">${s.value}</code> · ${s.help}</span>
                </span>
              </label>`,
            )}
          </div>
        </ui-field>
        <ui-field label="Expires after">
          <select
            class="input"
            @change=${(/** @type {Event} */ e) =>
              set({ expires_in_days: Number(/** @type {HTMLSelectElement} */ (e.target).value) })}
          >
            ${tokenLifetimes.map(
              (l) => html`<option value=${l.days} ?selected=${l.days === draft.peek().expires_in_days}>${l.label}</option>`,
            )}
          </select>
        </ui-field>
        ${when(this.props.error, () => html`<p class="error-text" role="alert">${this.props.error}</p>`)}
      </form>
      <div slot="footer" class="contents">
        ${when(problem, () => html`<span class="mr-auto text-xs text-subtlest">${problem}</span>`)}
        <button type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
        <button
          type="submit"
          form="create-token"
          class=${btn({ variant: 'primary' })}
          .disabled=${computed(() => !!problem() || this.props.busy())}
        >
          Create token
        </button>
      </div>
    </ui-modal>`;
  }
}
define('create-token-dialog', CreateTokenDialog);

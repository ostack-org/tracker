// @ts-check
// The rules of one transition: who may take it, what must hold before it
// moves, and what changes after. Edits go through the editor so the draft
// knows it changed.
//   <transition-rules .editor=${editor} .index=${2} .disabled=${false}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { builtinFields, newRule, ruleKind, ruleKinds, stageHints, stageNames } from '@/domain/issues/workflows.js';
import { useSettings } from './context.js';

/** @typedef {import('@/domain/issues/workflows.js').RuleStage} RuleStage */

const stages = /** @type {RuleStage[]} */ (Object.keys(ruleKinds));

class TransitionRules extends Component {
  static props = {
    editor: /** @type {import('@/application/issues/useWorkflowEditor.js').WorkflowEditor | null} */ (null),
    index: 0,
    disabled: false,
  };

  setup() {
    this.classList.add('block');
    const { config } = useSettings(this);
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { index, disabled } = this.props;
    const t = () => editor.draft().transitions[index()];
    const fields = computed(() => [
      ...builtinFields,
      ...(config.data()?.fields ?? []).map((f) => ({ value: f.id, label: f.name })),
    ]);
    /** @param {RuleStage} stage @param {string} type */
    const label = (stage, type) => ruleKind(stage, type)?.label ?? `Unsupported rule (${type})`;
    /** @param {RuleStage} stage @param {Event} e */
    function add(stage, e) {
      const select = /** @type {HTMLSelectElement} */ (e.target);
      if (!select.value) return;
      const type = select.value;
      editor.edit((d) => d.transitions[index.peek()][stage].push(newRule(stage, type)));
      select.value = '';
    }
    const small = 'input mt-1 input-sm text-xs';

    return html`<div class="grid gap-5">
      ${stages.map(
        (stage) => html`<div>
          <h4 class="group-title">${stageNames[stage]}</h4>
          <p class="mb-2 text-xs text-subtle">${stageHints[stage]}</p>
          <ul class="space-y-1.5">
            ${each(
              () => t()?.[stage],
              (rule) => rule,
              (rule) => html`<li class="flex items-center gap-1.5 rounded-md bg-sunken px-2 py-1.5 text-sm">
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-text">${label(stage, rule.type)}</span>
                  ${ruleKind(stage, rule.type)?.field
                    ? html`<select
                        class=${small}
                        aria-label="Field"
                        .disabled=${disabled}
                        @change=${(/** @type {Event} */ e) =>
                          editor.edit(() => (rule.field = /** @type {HTMLSelectElement} */ (e.target).value))}
                      >
                        ${each(
                          fields,
                          (f) => f.value,
                          (f) => html`<option value=${f.value} ?selected=${f.value === rule.field}>${f.label}</option>`,
                        )}
                      </select>`
                    : null}
                  ${ruleKind(stage, rule.type)?.value
                    ? html`<input
                        class=${small}
                        maxlength="60"
                        placeholder="label"
                        aria-label="Label"
                        .disabled=${disabled}
                        .value=${rule.value ?? ''}
                        @input=${(/** @type {Event} */ e) =>
                          editor.edit(() => (rule.value = /** @type {HTMLInputElement} */ (e.target).value))}
                      />`
                    : null}
                </span>
                ${when(
                  () => !disabled(),
                  () => html`<button
                    type="button"
                    class=${btn({ variant: 'subtle', icon: true, size: 'sm' })}
                    aria-label="Remove rule"
                    @click=${() =>
                      editor.edit((d) => {
                        const list = d.transitions[index.peek()][stage];
                        list.splice(list.indexOf(rule), 1);
                      })}
                  >
                    <ui-icon name="x" size="14"></ui-icon>
                  </button>`,
                )}
              </li>`,
            )}
          </ul>
          ${stage === 'conditions'
            ? when(
                () => (t()?.conditions.length ?? 0) > 1,
                () => html`<label class="mt-1.5 flex items-center gap-1.5 text-xs text-subtle">
                  <input
                    type="checkbox"
                    class="size-3.5 accent-[var(--brand)]"
                    .disabled=${disabled}
                    .checked=${() => !!t()?.any_condition}
                    @change=${(/** @type {Event} */ e) =>
                      editor.edit((d) => (d.transitions[index.peek()].any_condition = /** @type {HTMLInputElement} */ (e.target).checked))}
                  />
                  Any one of these is enough
                </label>`,
              )
            : null}
          ${when(
            () => !t()?.[stage].length,
            () => html`<p class="text-xs text-subtlest">${stage === 'conditions' ? 'Anyone who can edit' : 'Nothing'}</p>`,
          )}
          ${when(
            () => !disabled(),
            () => html`<select
              class="input mt-1.5 input-sm text-xs"
              aria-label=${`Add to ${stageNames[stage]}`}
              @change=${(/** @type {Event} */ e) => add(stage, e)}
            >
              <option value="">Add…</option>
              ${ruleKinds[stage].map((k) => html`<option value=${k.type}>${k.label}</option>`)}
            </select>`,
          )}
        </div>`,
      )}
    </div>`;
  }
}
define('transition-rules', TransitionRules);

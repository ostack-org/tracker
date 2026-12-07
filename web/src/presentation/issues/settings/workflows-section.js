// @ts-check
// The workflows of the organization or space and, in a space, which one each
// work type follows.
import { Component, computed, define, each, effect, html, signal, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, btn } from '@ostack/ui/index.js';
import { useWorkflowSettings } from '@/application/issues/useWorkflowSettings.js';
import { byLevel } from '@/domain/issues/hierarchy.js';
import { blankDraft, draftOf, plain } from '@/domain/issues/workflows.js';
import { useSettings } from './context.js';
import './workflow/workflow-editor.js';

/** @typedef {import('@/domain/issues/workflows.js').Workflow} Workflow */

class WorkflowsSection extends Component {
  setup() {
    this.classList.add('block');
    const settings = useSettings(this);
    const { config, canWrite, space } = settings;
    const workflows = useWorkflowSettings(settings);
    const list = computed(() => workflows.list.data()?.workflows ?? []);
    const orgDefault = computed(() => list().find((w) => w.default));

    const editing = signal(
      /** @type {{ draft: import('@/domain/issues/workflows.js').WorkflowDraft, known: import('@/domain/issues/workflows.js').WorkflowStatus[], readonly: boolean } | null} */ (null),
    );
    /** @param {Workflow} w */
    const edit = (w) => editing.set({ draft: draftOf(w), known: w.statuses, readonly: !workflows.editable(w) });
    const add = () => editing.set({ draft: blankDraft(config.data()?.statuses ?? []), known: [], readonly: false });
    /** @param {Workflow} w */
    async function remove(w) {
      if (await askToConfirm({ title: `Delete the workflow “${w.name}”?`, action: 'Delete', danger: true })) await workflows.remove(w.id);
    }

    /** The space's picks, edited here and saved together. */
    const scheme = signal(/** @type {import('@/domain/issues/workflows.js').WorkflowScheme} */ ({ default: null, types: [] }));
    effect(() => {
      const s = workflows.list.data()?.scheme;
      if (s) scheme.set(plain(s));
    });
    const types = computed(() => byLevel(config.data()?.issue_types ?? []));
    /** @param {string} type */
    const pickOf = (type) => scheme().types.find((t) => t.type === type)?.workflow ?? '';
    /** @param {string} type @param {string} workflow */
    function pick(type, workflow) {
      const s = scheme.peek();
      const rest = s.types.filter((t) => t.type !== type);
      scheme.set({ ...s, types: workflow ? [...rest, { type, workflow }] : rest });
    }
    const fallback = computed(() => list().find((w) => w.id === scheme().default)?.name ?? orgDefault()?.name ?? '');
    const dirty = computed(() => JSON.stringify(scheme()) !== JSON.stringify(workflows.list.data()?.scheme));
    /** @param {Workflow} w */
    const usage = (w) => {
      const s = workflows.list.data()?.scheme;
      if (!s) return [];
      return types().filter((t) => (s.types.find((x) => x.type === t.id)?.workflow ?? s.default ?? orgDefault()?.id) === w.id);
    };
    const small = btn({ variant: 'subtle', size: 'sm' });
    return html`<section>
      <div class="mb-1 flex items-center gap-2">
        <h2 class="section-title">Workflows</h2>
        ${when(
          canWrite,
          () => html`<button type="button" class=${`${btn({ variant: 'primary', size: 'sm' })} ml-auto`} @click=${add}>
            <ui-icon name="plus" size="14"></ui-icon> Add
          </button>`,
        )}
      </div>
      <p class="mb-3 text-sm text-subtle">
        A workflow is the statuses work items move through and the transitions between them. Rules on a transition decide who
        can take it, what must be true first, and what changes after.
        ${() => (space() ? `Workflows added here are for ${space()} only.` : 'Work types follow the default unless their space picks another.')}
      </p>

      <div class="mb-6 overflow-hidden rounded-lg border border-border rows">
        ${each(
          list,
          (w) => w.id,
          (w) => html`<div class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
            <button type="button" class="font-medium text-text hover:underline" @click=${() => edit(w)}>${w.name}</button>
            ${w.default ? html`<span class="lozenge bg-selected text-text">Default</span>` : null}
            ${when(space, () => html`<span class="lozenge bg-neutral text-subtle">${w.space ?? 'Organization'}</span>`)}
            <span class="text-xs text-subtlest">
              ${() =>
                `${w.statuses.length} statuses · ${w.transitions.length} transitions${
                  space() && usage(w).length ? ` · used by ${usage(w).map((t) => t.name).join(', ')}` : ''
                }`}
            </span>
            <span class="ml-auto flex gap-1">
              <button type="button" class=${small} @click=${() => edit(w)}>${workflows.editable(w) ? 'Edit' : 'View'}</button>
              ${when(
                () => !space() && canWrite() && !w.default && !w.space,
                () => html`<button type="button" class=${small} @click=${() => workflows.makeDefault(w.id)}>Make default</button>`,
              )}
              ${workflows.editable(w) && !w.default
                ? html`<button type="button" class=${small} @click=${() => remove(w)}>Delete</button>`
                : null}
            </span>
          </div>`,
        )}
        ${when(workflows.list.loading, () => html`<p class="px-4 py-3 text-sm text-subtlest">Loading…</p>`)}
      </div>

      ${when(
        space,
        () => html`<h3 class="group-title mb-1">Workflow per work type</h3>
          <p class="mb-3 text-sm text-subtle">Switching a type is refused while its items are in statuses the new workflow lacks.</p>
          <div class="overflow-hidden rounded-lg border border-border rows">
            <div class="flex items-center gap-3 border-b border-border px-4 py-2">
              <span class="flex-1 text-sm text-subtle">Types not listed below</span>
              <select
                class="input w-56 text-sm"
                .disabled=${() => !canWrite()}
                aria-label="Workflow for other types"
                @change=${(/** @type {Event} */ e) => scheme.set({ ...scheme.peek(), default: /** @type {HTMLSelectElement} */ (e.target).value || null })}
              >
                <option value="" ?selected=${() => !scheme().default}>${() => `Organization default (${orgDefault()?.name ?? ''})`}</option>
                ${each(
                  list,
                  (w) => w.id,
                  (w) => html`<option value=${w.id} ?selected=${() => scheme().default === w.id}>${w.name}</option>`,
                )}
              </select>
            </div>
            ${each(
              types,
              (t) => t.id,
              (t) => html`<div class="flex items-center gap-3 border-b border-border px-4 py-2">
                <span class="flex-1 text-sm text-text">${t.name}</span>
                <select
                  class="input w-56 text-sm"
                  .disabled=${() => !canWrite()}
                  aria-label=${`Workflow for ${t.name}`}
                  @change=${(/** @type {Event} */ e) => pick(t.id, /** @type {HTMLSelectElement} */ (e.target).value)}
                >
                  <option value="" ?selected=${() => !pickOf(t.id)}>${() => `Same as other types (${fallback()})`}</option>
                  ${each(
                    list,
                    (w) => w.id,
                    (w) => html`<option value=${w.id} ?selected=${() => pickOf(t.id) === w.id}>${w.name}</option>`,
                  )}
                </select>
              </div>`,
            )}
          </div>
          ${when(
            canWrite,
            () => html`<div class="mt-3 flex justify-end">
              <button type="button" class=${btn({ variant: 'primary' })} .disabled=${() => !dirty()} @click=${() => workflows.setScheme(scheme.peek())}>
                Save
              </button>
            </div>`,
          )}`,
      )}
      ${when(
        editing,
        () => html`<workflow-editor
          .draft=${editing.peek()?.draft}
          .known=${editing.peek()?.known}
          .readonly=${editing.peek()?.readonly}
          .workflows=${workflows}
          @close=${() => editing.set(null)}
        ></workflow-editor>`,
      )}
    </section>`;
  }
}
define('workflows-section', WorkflowsSection);

// @ts-check
// Create or edit a workflow on a diagram: statuses as boxes, transitions as
// the lines between them, and a panel for whatever is selected. Emits close.
//
//   <workflow-editor .draft=${…} .known=${…} .workflows=${…} .readonly=${false} @close=${…}>
import { Component, computed, define, html, signal, when } from '@/shared/reactive/index.js';
import { askToConfirm, btn, typed } from '@/shared/ui/index.js';
import { statusTone } from '@/domain/issues/status.js';
import { useWorkflowEditor } from '@/application/issues/useWorkflowEditor.js';
import { useSettings } from '../context.js';
import './add-status-menu.js';
import './add-transition-menu.js';
import './overview-panel.js';
import './status-panel.js';
import './transition-panel.js';
import './workflow-canvas.js';

/** @type {{ category: import('@/domain/issues/types.js').Category, label: string, tone: import('@/shared/ui/index.js').Tone }[]} */
const categories = [
  { category: 'todo', label: 'To do', tone: 'todo' },
  { category: 'in_progress', label: 'In progress', tone: 'prog' },
  { category: 'done', label: 'Done', tone: 'done' },
];

class WorkflowEditorDialog extends Component {
  static props = {
    draft: /** @type {import('@/domain/issues/workflows.js').WorkflowDraft | null} */ (null),
    /** Statuses the workflow already holds, which may include other spaces'. @type {import('@/domain/issues/workflows.js').WorkflowStatus[]} */
    known: [],
    workflows: /** @type {import('@/application/issues/useWorkflowSettings.js').WorkflowSettings | null} */ (null),
    readonly: false,
  };

  setup() {
    const { config, error } = useSettings(this);
    const workflows = /** @type {NonNullable<ReturnType<typeof this.props.workflows.peek>>} */ (this.props.workflows.peek());
    const known = this.props.known.peek();
    const readonly = this.props.readonly.peek();

    /** Every status this workflow may hold. */
    const statuses = computed(() => {
      /** @type {Map<string, { id: string, name: string, category: import('@/domain/issues/types.js').Category, tone: import('@/shared/ui/index.js').Tone }>} */
      const out = new Map();
      const colors = new Map((config.data()?.statuses ?? []).map((s) => [s.id, s.color]));
      for (const s of known)
        out.set(s.id, {
          id: s.id,
          name: s.space ? `${s.name} (${s.space})` : s.name,
          category: s.category,
          tone: statusTone(s.category, colors.get(s.id)),
        });
      for (const s of config.data()?.statuses ?? [])
        if (!out.has(s.id)) out.set(s.id, { ...s, tone: statusTone(s.category, s.color) });
      return out;
    });
    /** @param {string} id */
    const nameOf = (id) => statuses().get(id)?.name ?? 'Unknown status';
    /** @param {string} id @returns {import('@/shared/ui/index.js').Tone} */
    const toneOf = (id) => statuses().get(id)?.tone ?? 'todo';

    const editor = useWorkflowEditor(/** @type {any} */ (this.props.draft.peek()), nameOf);
    const { draft, selection } = editor;
    const inWorkflow = computed(() => draft().statuses.map((id) => ({ id, name: nameOf(id) })));
    /** @param {import('@/domain/issues/types.js').Category} category */
    const outside = (category) =>
      [...statuses().values()].filter((s) => s.category === category && !draft().statuses.includes(s.id));
    const taken = computed(() => [...statuses().values()].map((s) => s.name));
    /** @param {string} name @param {import('@/domain/issues/types.js').Category} category */
    async function create(name, category) {
      const id = await workflows.createStatus(name, category);
      if (id) editor.addStatus(id);
    }

    /** @type {HTMLElement & { close: () => Promise<void> }} */
    let dialog;
    const canClose = async () =>
      readonly ||
      !editor.dirty() ||
      (await askToConfirm({
        title: 'Discard your changes?',
        message: 'Your changes to this workflow will be lost.',
        action: 'Discard',
        danger: true,
      }));
    const saving = signal(false);
    async function save() {
      saving.set(true);
      const ok = await workflows.save(draft.peek());
      saving.set(false);
      if (!ok) return;
      editor.markSaved();
      dialog.close();
    }
    const blocked = computed(() => !draft().name.trim() || editor.lost().length > 0 || (!!draft().id && !editor.dirty()) || saving());
    const selected = computed(() => {
      const s = selection();
      if (s?.kind === 'status' && draft().statuses.includes(s.id)) return s;
      if (s?.kind === 'transition' && draft().transitions[s.index]) return s;
      return null;
    });
    const selectedStatus = computed(() => {
      const s = selected();
      return s?.kind === 'status' ? s.id : null;
    });
    const summary = computed(() => {
      const n = draft().statuses.length;
      const m = draft().transitions.length;
      return `${n} ${n === 1 ? 'status' : 'statuses'} · ${m} ${m === 1 ? 'transition' : 'transitions'}`;
    });

    const panel = () => {
      const s = selected();
      if (s?.kind === 'transition')
        return html`<transition-panel .editor=${editor} .index=${s.index} .statuses=${inWorkflow} .readonly=${readonly}></transition-panel>`;
      if (s?.kind === 'status')
        return html`<status-panel
          .editor=${editor}
          .statusId=${s.id}
          .category=${statuses.peek().get(s.id)?.category}
          .tone=${toneOf(s.id)}
          .nameOf=${nameOf}
          .readonly=${readonly}
        ></status-panel>`;
      return html`<overview-panel
        .editor=${editor}
        .statuses=${inWorkflow}
        .nameOf=${nameOf}
        .toneOf=${toneOf}
        .readonly=${readonly}
      ></overview-panel>`;
    };

    return html`<ui-fullscreen-dialog
      .title=${computed(() => draft().name || 'New workflow')}
      .canClose=${canClose}
      ref=${(/** @type {any} */ el) => (dialog = el)}
      @close=${() => this.emit('close')}
    >
      <header class="flex items-center gap-2 border-b border-border px-3 py-2">
        <button type="button" class=${btn({ variant: 'subtle', icon: true })} aria-label="Back to settings" title="Back" data-close>
          <ui-icon name="arrow-left" size="18"></ui-icon>
        </button>
        <input
          class="min-w-0 max-w-sm flex-1 rounded-md border-2 border-transparent bg-transparent px-1.5 py-0.5 text-base font-semibold text-text outline-none placeholder:text-subtlest hover:bg-hover focus:bg-input"
          maxlength="60"
          placeholder="Name the workflow"
          aria-label="Workflow name"
          ?readonly=${readonly}
          .value=${() => draft().name}
          @input=${(/** @type {Event} */ e) => editor.edit((d) => (d.name = /** @type {HTMLInputElement} */ (e.target).value))}
        />
        <span class="hidden text-sm text-subtlest sm:inline">${summary}</span>
        ${readonly
          ? html`<span class="lozenge bg-neutral text-subtle">View only</span>`
          : when(editor.dirty, () => html`<span class="text-xs text-subtlest">Unsaved changes</span>`)}
        <div class="ml-auto flex gap-2">
          ${readonly
            ? html`<button type="button" class=${btn()} data-close>Close</button>`
            : html`<button type="button" class=${btn({ variant: 'subtle' })} .disabled=${() => !editor.dirty()} @click=${editor.discard}>
                  Discard
                </button>
                <button type="button" class=${btn({ variant: 'primary' })} .disabled=${blocked} @click=${save}>
                  ${() => (draft().id ? 'Save workflow' : 'Create workflow')}
                </button>`}
        </div>
      </header>

      ${when(error, () => html`<ui-error-banner class="mx-4 mt-3" @dismiss=${() => error.set('')}>${error}</ui-error-banner>`)}

      <div class="flex min-h-0 flex-1">
        <aside class="flex w-80 shrink-0 flex-col border-r border-border bg-panel" aria-label="Details">
          ${when(
            selected,
            () => html`<button
              type="button"
              class="flex items-center gap-1 border-b border-border px-3 py-2 text-left text-xs text-subtle hover:text-text"
              @click=${() => editor.select(null)}
            >
              <ui-icon name="chevron-left" size="14"></ui-icon> Whole workflow
            </button>`,
          )}
          <div class="min-h-0 flex-1 overflow-y-auto">${panel}</div>
        </aside>
        <main class="min-w-0 flex-1">
          <workflow-canvas .editor=${editor} .nameOf=${nameOf} .toneOf=${toneOf} .readonly=${readonly}>
            ${categories.map(
              (c) => html`<add-status-menu
                slot="dock"
                .label=${c.label}
                .tone=${c.tone}
                .options=${computed(() => outside(c.category))}
                .taken=${taken}
                @add=${(/** @type {CustomEvent} */ e) => editor.addStatus(e.detail)}
                @create=${(/** @type {CustomEvent} */ e) => create(e.detail, c.category)}
              ></add-status-menu>`,
            )}
            <add-transition-menu
              slot="dock"
              .statuses=${inWorkflow}
              .selected=${selectedStatus}
              @add=${(/** @type {CustomEvent} */ e) => editor.addTransition(e.detail.from, e.detail.to)}
            ></add-transition-menu>
          </workflow-canvas>
        </main>
      </div>
    </ui-fullscreen-dialog>`;
  }
}
define('workflow-editor', WorkflowEditorDialog);

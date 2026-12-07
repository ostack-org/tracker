// @ts-check
// The selected status: where work items start, whether every status may move
// into it, and the transitions in and out of it.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, softTone } from '@ostack/ui/index.js';
import { categoryLabels } from '@/domain/issues/status.js';

class StatusPanel extends Component {
  static props = {
    editor: /** @type {import('@/application/issues/useWorkflowEditor.js').WorkflowEditor | null} */ (null),
    statusId: '',
    category: /** @type {import('@/domain/issues/types.js').Category | undefined} */ (undefined),
    tone: /** @type {import('@ostack/ui/index.js').Tone} */ ('todo'),
    nameOf: /** @type {(id: string) => string} */ (() => ''),
    readonly: false,
  };

  setup() {
    this.classList.add('block', 'h-full');
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { statusId, category, tone, readonly } = this.props;
    const id = statusId.peek();
    const nameOf = this.props.nameOf.peek();
    const d = editor.draft;
    const initial = computed(() => d().initial_status === id);
    const incoming = computed(() => d().transitions.flatMap((t, i) => (t.to === id ? [{ t, i }] : [])));
    const outgoing = computed(() =>
      d().transitions.flatMap((t, i) => (t.to !== id && (t.from.length === 0 || t.from.includes(id)) ? [{ t, i }] : [])),
    );
    /** @param {string[]} from */
    const sources = (from) => (from.length ? from.map(nameOf).join(', ') : 'Any');
    /** @param {string} title @param {typeof incoming} list @param {boolean} into */
    const group = (title, list, into) => html`<section>
      <h3 class="eyebrow mb-1.5">${title}</h3>
      ${when(
        () => list().length > 0,
        () => html`<ul class="space-y-1">
          ${each(
            list,
            ({ i }) => i,
            ({ t, i }) => html`<li>
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                @click=${() => editor.selectTransition(i)}
              >
                <span class="min-w-0 flex-1 truncate text-text">${t.name || 'Unnamed'}</span>
                <span class="flex shrink-0 items-center gap-1 text-xs text-subtlest">
                  ${into ? sources(t.from) : html`<ui-icon name="arrow-right" size="11"></ui-icon>${nameOf(t.to)}`}
                </span>
              </button>
            </li>`,
          )}
        </ul>`,
        () => html`<p class="px-2 text-sm text-subtlest">None</p>`,
      )}
    </section>`;

    return html`<div class="flex h-full flex-col">
      <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <div>
          <h2 class="section-title">Status</h2>
          <p class="text-sm text-subtle">Where work items stand. Rename it in Statuses.</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="lozenge uppercase" style=${() => softTone(tone())}>${nameOf(id)}</span>
          ${when(category, () => html`<span class="text-xs text-subtlest">${() => categoryLabels[/** @type {'todo'} */ (category())]}</span>`)}
        </div>

        <div class="space-y-3">
          <div class="flex items-center gap-2 text-sm">
            <ui-icon name="play" size="14" class="text-subtle"></ui-icon>
            ${when(
              initial,
              () => html`<span class="text-text">New work items start here</span>`,
              () => html`<span class="text-subtle">Work items start elsewhere</span>${when(
                  () => !readonly(),
                  () => html`<button type="button" class=${`${btn({ variant: 'subtle', size: 'sm' })} ml-auto`} @click=${() => editor.setInitial(id)}>
                    Start here
                  </button>`,
                )}`,
            )}
          </div>
          <label class="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              class="mt-0.5 size-4 accent-[var(--brand)]"
              .disabled=${readonly}
              .checked=${() => editor.isOpenFromAny(id)}
              @change=${(/** @type {Event} */ e) => editor.setOpenFromAny(id, /** @type {HTMLInputElement} */ (e.target).checked)}
            />
            <span>
              <span class="block text-text">Any status can move here</span>
              <span class="block text-xs text-subtle"
                >Adds a transition open from every status, shown as
                <ui-icon name="zap" size="11" class="inline"></ui-icon> on the diagram.</span
              >
            </span>
          </label>
        </div>

        ${group('Transitions in', incoming, true)} ${group('Transitions out', outgoing, false)}
      </div>
      ${when(
        () => !readonly(),
        () => html`<div class="border-t border-border p-4">
          <button
            type="button"
            class=${btn({ variant: 'danger', size: 'sm' })}
            .disabled=${() => d().statuses.length <= 1}
            @click=${() => editor.removeStatus(id)}
          >
            Remove from workflow
          </button>
          <p class="mt-2 text-xs text-subtlest">Saving is refused while work items are in it; move them first.</p>
        </div>`,
      )}
    </div>`;
  }
}
define('status-panel', StatusPanel);

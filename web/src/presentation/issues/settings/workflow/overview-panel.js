// @ts-check
// With nothing selected: the whole workflow as an outline, each status with
// the moves out of it, plus where work starts and what blocks saving.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { boldTone } from '@ostack/ui/index.js';

class OverviewPanel extends Component {
  static props = {
    editor: /** @type {import('@/application/issues/useWorkflowEditor.js').WorkflowEditor | null} */ (null),
    statuses: /** @type {{ id: string, name: string }[]} */ ([]),
    nameOf: /** @type {(id: string) => string} */ (() => ''),
    toneOf: /** @type {(id: string) => import('@ostack/ui/index.js').Tone} */ (() => 'todo'),
    readonly: false,
  };

  setup() {
    this.classList.add('block');
    const editor = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { statuses, readonly } = this.props;
    const nameOf = this.props.nameOf.peek();
    const toneOf = this.props.toneOf.peek();
    const d = editor.draft;
    const lost = computed(() => new Set(editor.lost()));
    /** Statuses from where work starts onwards, then the rest in their order. */
    const outline = computed(() => {
      const start = d().initial_status;
      const ordered = [start, ...d().statuses.filter((s) => s !== start)];
      return ordered
        .filter((s) => d().statuses.includes(s))
        .map((id) => ({
          id,
          moves: d().transitions.flatMap((t, i) => (t.from.includes(id) ? [{ t, i }] : [])),
        }));
    });
    const anywhere = computed(() => d().transitions.flatMap((t, i) => (t.from.length === 0 ? [{ t, i }] : [])));
    const move = 'flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs text-subtle hover:bg-hover hover:text-text';

    return html`<div class="space-y-5 p-4">
      <ui-field label="New work items start in">
        <select
          class="input"
          .disabled=${readonly}
          @change=${(/** @type {Event} */ e) => editor.edit((x) => (x.initial_status = /** @type {HTMLSelectElement} */ (e.target).value))}
        >
          ${each(
            statuses,
            (s) => s.id,
            (s) => html`<option value=${s.id} ?selected=${() => d().initial_status === s.id}>${s.name}</option>`,
          )}
        </select>
      </ui-field>

      ${when(
        () => lost().size > 0,
        () => html`<p class="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">
          Nothing leads to ${() => [...lost()].map(nameOf).join(', ')}. Add a transition into each before saving.
        </p>`,
      )}

      <section>
        <h3 class="eyebrow mb-1 px-2">How work moves</h3>
        <ul class="space-y-0.5">
          ${each(
            outline,
            (s) => s.id,
            (s) => html`<li>
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                @click=${() => editor.select({ kind: 'status', id: s.id })}
              >
                <span class="size-2 shrink-0 rounded-full" style=${() => ({ background: boldTone(toneOf(s.id)).background })}></span>
                <span class="min-w-0 flex-1 truncate font-medium text-text">${nameOf(s.id)}</span>
                ${s.id === d.peek().initial_status
                  ? html`<ui-icon name="play" size="12" class="shrink-0 fill-current text-brand" aria-label="Start"></ui-icon>`
                  : null}
                ${when(() => lost().has(s.id), () => html`<span class="shrink-0 text-xs text-danger">unreachable</span>`)}
              </button>
              <ul class="ml-[13px] border-l border-border pl-2">
                ${s.moves.map(
                  ({ t, i }) => html`<li>
                    <button type="button" class=${move} @click=${() => editor.selectTransition(i)}>
                      <ui-icon name="arrow-right" size="12" class="shrink-0"></ui-icon>
                      <span class="min-w-0 truncate">${nameOf(t.to)}</span>
                      <span class="ml-auto min-w-0 truncate text-subtlest">${t.name}</span>
                    </button>
                  </li>`,
                )}
                ${s.moves.length ? null : html`<li class="px-2 py-1 text-xs text-subtlest">No way out</li>`}
              </ul>
            </li>`,
          )}
        </ul>
      </section>

      ${when(
        () => anywhere().length > 0,
        () => html`<section>
          <h3 class="eyebrow mb-1 px-2">From any status</h3>
          <ul class="space-y-0.5">
            ${each(
              anywhere,
              ({ i }) => i,
              ({ t, i }) => html`<li>
                <button type="button" class=${move} @click=${() => editor.selectTransition(i)}>
                  <ui-icon name="zap" size="12" class="shrink-0"></ui-icon>
                  <span class="min-w-0 truncate">${nameOf(t.to)}</span>
                  <span class="ml-auto min-w-0 truncate text-subtlest">${t.name}</span>
                </button>
              </li>`,
            )}
          </ul>
        </section>`,
      )}

      ${when(
        () => !readonly(),
        () => html`<p class="px-2 text-xs leading-relaxed text-subtlest">
          Drag between statuses to connect them (or use Add transition), drag a status to move it, and click or press Enter on anything to edit it. The layout is saved
          with the workflow.
        </p>`,
      )}
    </div>`;
  }
}
define('overview-panel', OverviewPanel);

// @ts-check
// Writing a status update: a health call and a short write-up.
//   <update-composer .feed=${updateFeed}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { healths } from '@/domain/projects/plan.js';

class UpdateComposer extends Component {
  static props = { feed: /** @type {ReturnType<typeof import('@/application/projects/useUpdateFeed.js').useUpdateFeed> | null} */ (null) };

  setup() {
    this.classList.add('mb-6', 'block');
    const feed = /** @type {NonNullable<ReturnType<typeof this.props.feed.peek>>} */ (this.props.feed.peek());
    return html`${when(
      () => !feed.writing(),
      () => html`<button type="button" class="w-full rounded-lg border border-border px-4 py-3 text-left text-sm text-subtlest hover:bg-hover" @click=${() => feed.writing.set(true)}>
        Write an update…
      </button>`,
      () => html`<div class="rounded-lg border border-border p-3">
        <div class="mb-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Health">
          ${healths.map(
            (h) => html`<button
              type="button"
              role="radio"
              aria-checked=${() => String(feed.health() === h.k)}
              class=${() => `inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm ${feed.health() === h.k ? 'border-border-bold bg-selected text-text' : 'border-transparent text-subtle hover:bg-hover'}`}
              @click=${() => feed.health.set(h.k)}
            >
              <span class="size-2 rounded-full" style=${{ background: h.color }}></span>${h.label}
            </button>`,
          )}
        </div>
        <ui-markdown-editor
          variant="field"
          .value=${feed.body}
          .editable=${true}
          .placeholder=${"What changed, what's next, any risks?"}
          @update=${(/** @type {CustomEvent<string>} */ e) => feed.body.set(e.detail)}
        ></ui-markdown-editor>
        ${when(feed.error, () => html`<p class="mt-2 error-text" role="alert">${feed.error}</p>`)}
        <div class="mt-2 flex justify-end gap-2">
          <button type="button" class=${btn({ variant: 'subtle' })} @click=${() => feed.writing.set(false)}>Cancel</button>
          <button type="button" class=${btn({ variant: 'primary' })} .disabled=${feed.busy} @click=${() => feed.submit()}>Post update</button>
        </div>
      </div>`,
    )}`;
  }
}
define('update-composer', UpdateComposer);

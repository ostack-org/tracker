// @ts-check
// Markdown text: a textarea with a formatting toolbar and a preview. It stores
// plain Markdown, so agents read and write it as it is. Read-only, it shows the
// rendered text.
//
// Give it .value and take update. Ctrl+Enter emits submit and Esc cancel, for
// comment boxes. Variants: inline blends into the page until hovered, field is
// a bordered input like the rest of a form, page pins the toolbar on top for
// documents. The styles are in kit.css. Give it labelledby, the id of the
// visible text that names it, wherever there is some.
//
// With inplace, an editable one shows the rendered text until it is clicked or
// focused, and goes back to it when focus leaves, for text that is read more
// often than written, such as a description or a document.
import { Component, computed, define, effect, html, signal, when } from '@ostack/core/reactive/index.js';
import { toolbarKeys } from '../navigation/roving.js';
import { renderMarkdown } from '../lib/markdown.js';
import '../icons/ui-icon.js';
import { continueList } from './commands.js';
import { tools } from './tools.js';

/** @typedef {import('./commands.js').Edit} Edit */
/** @typedef {'inline' | 'field' | 'page'} EditorVariant */

/**
 * Replaces only what changed, through the browser's own editing, so Ctrl+Z
 * undoes a format like any typing.
 * @param {HTMLTextAreaElement} el
 * @param {Edit} next
 */
function apply(el, next) {
  const old = el.value;
  let a = 0;
  while (a < old.length && a < next.text.length && old[a] === next.text[a]) a++;
  let b = 0;
  while (
    b < old.length - a &&
    b < next.text.length - a &&
    old[old.length - 1 - b] === next.text[next.text.length - 1 - b]
  )
    b++;
  const insert = next.text.slice(a, next.text.length - b);
  el.focus();
  el.setSelectionRange(a, old.length - b);
  const done = insert
    ? document.execCommand('insertText', false, insert)
    : document.execCommand('delete');
  if (!done || el.value !== next.text) {
    el.value = next.text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  el.setSelectionRange(next.start, next.end);
}

export class UiMarkdownEditor extends Component {
  static props = {
    value: '',
    editable: true,
    placeholder: '',
    autofocus: false,
    variant: /** @type {EditorVariant} */ ('inline'),
    inplace: false,
    label: '',
    // The id of a visible element that names it, such as a section's heading.
    labelledby: '',
  };

  /** @type {HTMLTextAreaElement | null} */
  #area = null;
  /** @type {((caret: 'start' | 'end') => void) | null} */
  #edit = null;

  /** Puts the cursor at the start. */
  focus() {
    if (!this.#area && this.#edit) return this.#edit('start');
    this.#area?.focus();
    this.#area?.setSelectionRange(0, 0);
  }

  setup() {
    this.classList.add('block');
    const preview = signal(false);
    const rendered = computed(() => renderMarkdown(this.props.value()));
    const pinned = computed(() => this.props.variant() === 'page');
    const inplace = this.props.inplace;
    const editing = signal(false);
    // Where the cursor goes when an inplace editor opens.
    /** @type {'start' | 'end'} */
    let caret = 'end';
    // A tool that asks something first takes focus away, which is not leaving.
    let asking = 0;
    this.#edit = (at) => {
      if (!inplace.peek() || !this.props.editable.peek()) return;
      caret = at;
      editing.set(true);
    };
    /** @param {FocusEvent} e */
    const leave = (e) => {
      if (!inplace.peek() || asking) return;
      // The rendered text loses focus to the textarea that replaces it.
      if (e.target instanceof Element && e.target.classList.contains('md-view')) return;
      const to = e.relatedTarget;
      if (to instanceof Node && this.contains(to)) return;
      editing.set(false);
    };

    effect(() => {
      const v = this.props.value();
      if (this.#area && this.#area.value !== v) this.#area.value = v;
    });

    /** @param {import('./tools.js').Tool} tool */
    const run = async (tool) => {
      const el = this.#area;
      if (!el) return;
      const at = { text: el.value, start: el.selectionStart, end: el.selectionEnd };
      asking++;
      try {
        const next = await tool.run(at);
        if (next && this.#area === el) apply(el, next);
      } finally {
        asking--;
        if (this.#area === el && !this.contains(document.activeElement)) el.focus();
      }
    };

    /** @param {KeyboardEvent} e */
    const keydown = (e) => {
      const el = /** @type {HTMLTextAreaElement} */ (e.target);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        this.emit('submit');
      } else if (e.key === 'Escape') {
        this.emit('cancel');
      } else if (mod && !e.shiftKey && !e.altKey) {
        const tool = tools.find((t) => t?.key === e.key.toLowerCase());
        if (tool) {
          e.preventDefault();
          run(tool);
        }
      } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        const next = continueList({ text: el.value, start: el.selectionStart, end: el.selectionEnd });
        if (next) {
          e.preventDefault();
          apply(el, next);
        }
      }
    };

    const toolbar = () =>
      html`<div
        class=${() =>
          `md-toolbar ${pinned() ? 'md-toolbar-pinned' : 'md-toolbar-float'}${inplace() && !editing() ? ' md-toolbar-idle' : ''}`}
        role="toolbar"
        aria-label="Formatting"
        ref=${toolbarKeys}
      >
        ${tools.map((t) =>
          t
            ? html`<button
                type="button"
                class="md-tool"
                title=${t.label}
                aria-label=${t.label}
                ?disabled=${preview}
                @mousedown=${(/** @type {MouseEvent} */ e) => e.preventDefault()}
                @click=${() => run(t)}
              >
                <ui-icon name=${t.icon} size=${() => (pinned() ? 15 : 14)}></ui-icon>
              </button>`
            : html`<span class="md-divider"></span>`,
        )}
        ${when(
          () => !inplace(),
          () => html`<span class="md-divider"></span>
        <button
          type="button"
          class="md-tool"
          title=${() => (preview() ? 'Edit' : 'Preview')}
          aria-label=${() => (preview() ? 'Edit' : 'Preview')}
          aria-pressed=${() => String(preview())}
          @mousedown=${(/** @type {MouseEvent} */ e) => e.preventDefault()}
          @click=${() => {
            preview.update((v) => !v);
            if (!preview()) queueMicrotask(() => this.#area?.focus());
          }}
        >
          <ui-icon name=${() => (preview() ? 'pencil' : 'eye')} size=${() => (pinned() ? 15 : 14)}></ui-icon>
        </button>`,
        )}
      </div>`;

    const area = () =>
      html`<textarea
        class="md-input"
        .value=${this.props.value.peek()}
        placeholder=${this.props.placeholder}
        aria-label=${() => this.props.label() || this.props.placeholder() || null}
        aria-labelledby=${() => this.props.labelledby() || null}
        ref=${(/** @type {HTMLTextAreaElement} */ el) => {
          this.#area = el;
          if (inplace.peek())
            queueMicrotask(() => {
              if (this.#area !== el) return;
              el.focus();
              const at = caret === 'start' ? 0 : el.value.length;
              el.setSelectionRange(at, at);
            });
          else if (this.props.autofocus.peek()) queueMicrotask(() => el.focus());
        }}
        @input=${(/** @type {InputEvent} */ e) =>
          this.emit('update', /** @type {HTMLTextAreaElement} */ (e.target).value)}
        @focus=${() => this.emit('focus')}
        @blur=${() => this.emit('blur')}
        @keydown=${keydown}
      ></textarea>`;

    const shown = () =>
      html`<div
        class="md-preview rich-text"
        tabindex="0"
        .innerHTML=${rendered}
      ></div>`;

    // The rendered text of an inplace editor: focusing it, by click or Tab,
    // opens the textarea. A link in it is focused itself, so it still works.
    const view = () =>
      html`<div
        class="md-preview md-view rich-text"
        tabindex="0"
        role="textbox"
        aria-multiline="true"
        aria-label=${() => this.props.label() || this.props.placeholder() || null}
        aria-labelledby=${() => this.props.labelledby() || null}
        @focus=${() => this.#edit?.('end')}
      >
        ${when(
          () => this.props.value().trim() === '',
          () => html`<p class="md-placeholder">${this.props.placeholder}</p>`,
          () => html`<div .innerHTML=${rendered}></div>`,
        )}
      </div>`;

    return when(
      this.props.editable,
      () =>
        html`<div class=${() => `md-editor md-${this.props.variant()}`} @focusout=${leave}>
          ${toolbar()}
          <div class="md-box">
            ${when(
              inplace,
              () => when(editing, area, view),
              () => when(preview, shown, area),
            )}
          </div>
        </div>`,
      () => html`<div class="rich-text py-1.5" .innerHTML=${rendered}></div>`,
    );
  }
}
define('ui-markdown-editor', UiMarkdownEditor);

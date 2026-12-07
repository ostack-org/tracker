// @ts-check
// Adds a child inline: type a summary and press Enter.
//   <child-quick-add .divided=${true}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { typed } from '@ostack/ui/index.js';
import { watch } from '@ostack/core/reactive/index.js';
import '../marks/type-icon.js';
import { useDialog } from './context.js';

class ChildQuickAdd extends Component {
  static props = { divided: false };

  setup() {
    this.classList.add('block');
    const { children, addChild } = useDialog(this);
    const { adding, draft, submit, cancel, leave, focusRequest } = children;
    const kind = children.kind;
    const pending = children.create.pending;
    const empty = computed(() => !draft().trim());
    const divider = () => (this.props.divided() ? 'border-t border-border' : '');
    /** @type {HTMLInputElement | null} */
    let input = null;
    // Immediate: the field may be added because it was just asked for.
    watch(focusRequest, () => queueMicrotask(() => input?.focus()), { immediate: true });
    /** @param {KeyboardEvent} e */
    const keys = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      cancel();
    };

    return html`${when(
      adding,
      () => html`<form
        class=${() => `flex h-10 items-center gap-2 bg-input pl-3 pr-2 ${divider()}`}
        @submit=${(/** @type {SubmitEvent} */ e) => (e.preventDefault(), submit())}
      >
        <type-icon type=${() => kind().type}></type-icon>
        <input
          maxlength="255"
          placeholder="What needs to be done?"
          aria-label=${() => `New ${kind().noun} summary`}
          class="h-full min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-subtlest"
          .value=${draft}
          ref=${(/** @type {HTMLInputElement} */ el) => {
            input = el;
            el.focus();
          }}
          @input=${typed(draft)}
          @keydown=${keys}
          @blur=${leave}
        />
        <button
          type="submit"
          class=${() =>
            `grid size-6 place-items-center rounded-md border border-border text-subtle transition-colors enabled:hover:bg-hover enabled:hover:text-text disabled:opacity-60 ${
              empty() ? '' : 'border-focus text-text'
            }`}
          .disabled=${computed(() => empty() || pending())}
          aria-label="Create"
          title="Create (Enter)"
          @mousedown=${(/** @type {Event} */ e) => e.preventDefault()}
        >
          <ui-icon name="corner-down-left" size="14"></ui-icon>
        </button>
      </form>`,
      () => html`<button
        type="button"
        class=${() => `flex h-10 w-full items-center gap-2 pl-3 text-left text-sm text-subtle hover:bg-hover hover:text-text ${divider()}`}
        @click=${addChild}
      >
        <ui-icon name="plus" size="16"></ui-icon> Add ${() => kind().noun}
      </button>`,
    )}`;
  }
}
define('child-quick-add', ChildQuickAdd);

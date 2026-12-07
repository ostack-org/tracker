// @ts-check
// Asks for the comment a transition requires before it moves the item.
// Emits submit with the comment, or close if it was dismissed.
//   <transition-comment .transition=${…} @submit=${…} @close=${…}>
import { Component, define, html, signal } from '@ostack/core/reactive/index.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';

export class TransitionComment extends Component {
  static props = { /** @type {import('@/domain/issues/types.js').Transition | null} */ transition: null };

  setup() {
    const t = this.props.transition;
    const comment = signal('');
    let sent = false;
    /** @param {SubmitEvent} e */
    const submit = (e) => {
      e.preventDefault();
      sent = true;
      this.emit('submit', comment.peek().trim());
      this.querySelector('ui-modal')?.close();
    };

    return html`<ui-modal title=${() => t()?.name ?? ''} size="sm" @close=${() => !sent && this.emit('close')}>
      <form id="transition-comment" @submit=${submit}>
        <ui-field label=${() => `Moving to ${t()?.to_status.name} needs a comment`} required>
          <textarea
            class="input min-h-24 py-2"
            maxlength="10000"
            placeholder="What changed, or why"
            .value=${comment}
            @input=${typed(comment)}
            ref=${autofocus}
          ></textarea>
        </ui-field>
      </form>
      <div slot="footer" class="contents">
        <button type="button" class=${btn({ variant: 'subtle' })} data-close>Cancel</button>
        <button
          type="submit"
          form="transition-comment"
          class=${btn({ variant: 'primary' })}
          .disabled=${() => !comment().trim()}
        >
          Move
        </button>
      </div>
    </ui-modal>`;
  }
}
define('transition-comment', TransitionComment);

// @ts-check
// The box for a new comment.
//   <comment-form .activity=${useActivity(work)}>
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { useDialog } from './context.js';

class CommentForm extends Component {
  static props = { /** @type {ReturnType<typeof import('@/application/issues/useActivity.js').useActivity> | null} */ activity: null };

  setup() {
    this.classList.add('block');
    const { work } = useDialog(this);
    const a = /** @type {NonNullable<typeof this.props.activity extends import('@ostack/core/reactive/signals.js').Signal<infer T> ? T : never>} */ (
      this.props.activity.peek()
    );
    const { body, writing, submit } = a;
    const unsendable = computed(() => !body().trim() || a.add.pending());
    const cancel = () => {
      writing.set(false);
      body.set('');
    };

    return html`<form class="mb-6 flex gap-3" @submit=${(/** @type {SubmitEvent} */ e) => (e.preventDefault(), submit())}>
      <ui-avatar .person=${work.session.person} size="32"></ui-avatar>
      <div class="min-w-0 flex-1">
        ${when(
          writing,
          () => html`<ui-markdown-editor
              variant="field"
              .autofocus=${true}
              placeholder="Add a comment… Type **bold**, - list, \`code\` or \`\`\` for a block"
              .value=${body}
              @update=${(/** @type {CustomEvent<string>} */ e) => body.set(e.detail)}
              @submit=${submit}
              @cancel=${() => writing.set(false)}
            ></ui-markdown-editor>
            <div class="mt-2 flex gap-2">
              <button type="submit" class=${btn({ variant: 'primary' })} .disabled=${unsendable}>Save</button>
              <button type="button" class=${btn({ variant: 'subtle' })} @click=${cancel}>Cancel</button>
            </div>`,
          () => html`<button type="button" class="input text-left text-subtlest" @click=${() => writing.set(true)}>
              Add a comment…
            </button>
            <p class="mt-1.5 text-xs text-subtlest"><b>Pro tip:</b> press Ctrl+Enter to save</p>`,
        )}
      </div>
    </form>`;
  }
}
define('comment-form', CommentForm);

// @ts-check
// A record's description: a foldable markdown editor saved on leaving it.
// Emits update (open or closed).
//   <description-section .editor=${planEditor} ?can-write=${…} hint="…" ?open=${…}>
import { Component, computed, define, html, when } from '@/shared/reactive/index.js';

class DescriptionSection extends Component {
  static props = {
    editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null),
    canWrite: false,
    hint: '',
    open: true,
  };

  setup() {
    this.classList.add('mb-6', 'block');
    const { description, saveDescription } = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    const { canWrite, hint, open } = this.props;
    return html`<ui-section-toggle .open=${open} class="mb-1" @click=${() => this.emit('update', !open.peek())}>Description</ui-section-toggle>
      ${when(
        open,
        () => html`<ui-markdown-editor
          .value=${description}
          .editable=${canWrite}
          .placeholder=${computed(() => (canWrite() ? hint() : 'No description'))}
          @update=${(/** @type {CustomEvent<string>} */ e) => description.set(e.detail)}
          @blur=${saveDescription}
        ></ui-markdown-editor>`,
      )}`;
  }
}
define('description-section', DescriptionSection);

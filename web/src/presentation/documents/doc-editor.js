// @ts-check
// One document: title and markdown body, saved as you type. Recreated per
// document by docs-page, so switching documents flushes the pending save.
//   <doc-editor org="acme" space="PAY" id="…" .canEdit=${true} .groups=${…} .fresh=${false} @deleted=${…}>
import { Component, computed, define, effect, html, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, typed, uid } from '@ostack/ui/index.js';
import { useDocumentEditor } from '@/application/documents/useDocumentEditor.js';
import { errorMessage } from '@/shared/domain/errors.js';
import './doc-meta.js';

class DocEditor extends Component {
  static props = {
    org: '',
    space: '',
    id: '',
    canEdit: false,
    groups: /** @type {import('@/domain/documents/types.js').DocGroup[]} */ ([]),
    fresh: false,
  };

  setup() {
    this.classList.add('mx-auto', 'block', 'w-full', 'max-w-[760px]', 'px-10', 'pt-8', 'pb-24', 'max-sm:px-4');
    const { org, space, id, canEdit, groups, fresh } = this.props;
    const model = useDocumentEditor({ org, space, id, canEdit });
    const { doc, title, body, loaded, state, error, save } = model;

    /** @type {HTMLTextAreaElement | undefined} */
    let titleEl;
    const titleId = uid('doc-title');
    /** @type {HTMLElement & { focus: () => void } | undefined} */
    let editor;
    // A new document starts with the cursor in its title.
    effect(() => {
      if (loaded() && fresh.peek()) requestAnimationFrame(() => titleEl?.focus());
    });
    async function remove() {
      const sure = await askToConfirm({
        title: `Delete “${title.peek().trim() || 'Untitled'}”?`,
        message: "This can't be undone.",
        action: 'Delete',
        danger: true,
      });
      if (!sure) return;
      await model.remove();
      this.emit('deleted');
    }

    return html`${when(
      doc.error,
      () => html`<p class="error-text" role="alert">${() => errorMessage(doc.error())}</p>`,
      () =>
        html`${when(
          loaded,
          () => html`<doc-meta
              .doc=${doc.data}
              .groups=${groups}
              .canEdit=${canEdit}
              .state=${state}
              .error=${error}
              @move=${(/** @type {CustomEvent} */ e) => model.moveToGroup(e.detail)}
              @remove=${remove.bind(this)}
            ></doc-meta>
            ${when(
              canEdit,
              () => html`<div class="flex items-start gap-1">
                <textarea
                  id=${titleId}
                  rows="1"
                  maxlength="255"
                  placeholder="Untitled"
                  class="doc-title min-w-0 flex-1"
                  .value=${title}
                  @input=${typed(title)}
                  @keydown=${(/** @type {KeyboardEvent} */ e) => e.key === 'Enter' && (e.preventDefault(), editor?.focus())}
                  @blur=${save}
                  ref=${(/** @type {any} */ el) => (titleEl = el)}
                ></textarea>
                <label for=${titleId} class="title-pencil doc-title-pencil"
                  ><ui-icon name="pencil" size="16"></ui-icon><span class="sr-only">Title</span></label
                >
              </div>`,
              () => html`<h1 id=${titleId} class="doc-title">${() => title() || 'Untitled'}</h1>`,
            )}
            <ui-markdown-editor
              variant="page"
              label="Body"
              labelledby=${titleId}
              .value=${body}
              .editable=${canEdit}
              inplace
              .placeholder=${computed(() => (canEdit() ? 'Start writing… Type # for a heading, - for a list, [ ] for a checklist' : 'Empty'))}
              @update=${(/** @type {CustomEvent<string>} */ e) => body.set(e.detail)}
              @blur=${save}
              ref=${(/** @type {any} */ el) => (editor = el)}
            ></ui-markdown-editor>`,
          () => html`<div class="space-y-3">
            <div class="h-9 w-2/3 animate-pulse rounded-md bg-hover"></div>
            <div class="h-4 w-full animate-pulse rounded bg-hover"></div>
            <div class="h-4 w-5/6 animate-pulse rounded bg-hover"></div>
          </div>`,
        )}`,
    )}`;
  }
}
define('doc-editor', DocEditor);

// @ts-check
// The description: Markdown that saves itself.
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { useDescriptionAutosave } from '@/application/issues/useDescriptionAutosave.js';
import { uid } from '@ostack/ui/index.js';
import { useDialog } from './context.js';

class IssueDescription extends Component {
  setup() {
    this.classList.add('mb-6', 'block');
    const { work, sections } = useDialog(this);
    const { description, state, focus, leave } = useDescriptionAutosave(work);
    const heading = uid('description');

    return html`<ui-section-toggle
        id=${heading}
        class="mb-1 block"
        .open=${computed(() => sections.open('description'))}
        @click=${() => sections.toggle('description')}
        >Description</ui-section-toggle
      >
      ${when(
        () => sections.open('description'),
        () => html`<ui-markdown-editor
            labelledby=${heading}
            .value=${description}
            .editable=${work.canEdit}
            inplace
            placeholder=${() => (work.canEdit() ? 'Add a description… Type **bold**, # heading, - list or [ ] task' : 'None')}
            @update=${(/** @type {CustomEvent<string>} */ e) => description.set(e.detail)}
            @focus=${focus}
            @blur=${leave}
          ></ui-markdown-editor>
          ${when(
            work.canEdit,
            () => html`<ui-save-state .state=${state} class=${() => `mt-1 h-4 text-xs ${state() === 'error' ? '' : 'text-subtlest'}`}>
              <span slot="error">Couldn’t save. Your text is still here; edit to retry.</span>
            </ui-save-state>`,
          )}`,
      )}`;
  }
}
define('issue-description', IssueDescription);

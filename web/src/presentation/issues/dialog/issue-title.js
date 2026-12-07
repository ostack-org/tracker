// @ts-check
import { Component, computed, define, html } from '@ostack/core/reactive/index.js';
import { useTitleDraft } from '@/application/issues/useTitleDraft.js';
import { useDialog } from './context.js';

class IssueTitle extends Component {
  setup() {
    this.classList.add('flex', 'mb-3');
    const { work } = useDialog(this);
    const { title, editing, save } = useTitleDraft(work);
    const original = computed(() => work.item()?.title ?? '');
    const readonly = computed(() => !work.canEdit());
    return html`<ui-editable-title
      size="dialog"
      label="Summary"
      .value=${title}
      .original=${original}
      .readonly=${readonly}
      @update=${(/** @type {CustomEvent<string>} */ e) => title.set(e.detail)}
      @focus=${() => editing.set(true)}
      @commit=${save}
    ></ui-editable-title>`;
  }
}
define('issue-title', IssueTitle);

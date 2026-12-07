// @ts-check
// Add a child or a link without hunting for the section.
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { useDialog } from './context.js';

class IssueToolbar extends Component {
  setup() {
    this.classList.add('block');
    const { work, children, addChild, addLink } = useDialog(this);
    const kind = children.kind;
    const button = `${btn({ icon: true })} border border-border bg-transparent`;

    return html`${when(
      work.canEdit,
      () => html`<div class="mb-5 flex gap-2">
        ${when(
          children.allowed,
          () => html`<button
            type="button"
            class=${button}
            aria-label=${() => kind().addLabel}
            title=${() => kind().addLabel}
            @click=${addChild}
          >
            <ui-icon name="plus" size="16"></ui-icon>
          </button>`,
        )}
        <button type="button" class=${button} aria-label="Link work item" title="Link work item" @click=${addLink}>
          <ui-icon name="link2" size="16"></ui-icon>
        </button>
      </div>`,
    )}`;
  }
}
define('issue-toolbar', IssueToolbar);

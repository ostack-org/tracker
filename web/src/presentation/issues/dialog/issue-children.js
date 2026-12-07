// @ts-check
// Subtasks or child work items.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { useDialog } from './context.js';
import { childItemRow } from './child-item-row.js';
import './child-quick-add.js';

class IssueChildren extends Component {
  setup() {
    this.classList.add('block');
    const { work, children, sections, addChild } = useDialog(this);
    const items = children.children;
    const kind = children.kind;
    const canAdd = computed(() => work.canEdit() && children.allowed());
    const hasItems = computed(() => items().length > 0);

    return html`${when(
      () => items().length > 0 || canAdd(),
      () => html`<div class="mb-6">
        <div class="mb-2 flex items-center gap-1">
          <ui-section-toggle .open=${computed(() => sections.open('children'))} @click=${() => sections.toggle('children')}
            >${() => kind().heading}</ui-section-toggle
          >
          ${when(
            canAdd,
            () => html`<button
              type="button"
              class=${`${btn({ variant: 'subtle', size: 'sm', icon: true })} ml-auto w-6`}
              aria-label=${() => `Add ${kind().noun}`}
              title=${() => `Add ${kind().noun}`}
              @click=${addChild}
            >
              <ui-icon name="plus" size="16"></ui-icon>
            </button>`,
          )}
        </div>
        ${when(
          () => sections.open('children'),
          () => html`${when(
              hasItems,
              () => html`<div class="mb-2 flex items-center gap-3">
                <ui-progress-bar .done=${children.donePct}></ui-progress-bar>
                <span class="shrink-0 text-sm text-subtle">${children.donePct}% Done</span>
              </div>`,
            )}
            <div class="overflow-x-auto rounded-md border border-border">
              ${when(
                hasItems,
                () => html`<table class="w-full min-w-[560px] border-collapse text-sm">
                  <thead>
                    <tr>
                      <th class="table-head pl-3">Work</th>
                      <th class="table-head w-24">Priority</th>
                      <th class="table-head w-40">Assignee</th>
                      <th class="table-head w-36">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${each(
                      items,
                      (c) => c.key,
                      (c) => childItemRow(c, { work }),
                    )}
                  </tbody>
                </table>`,
              )}
              ${when(canAdd, () => html`<child-quick-add .divided=${hasItems}></child-quick-add>`)}
            </div>`,
        )}
      </div>`,
    )}`;
  }
}
define('issue-children', IssueChildren);

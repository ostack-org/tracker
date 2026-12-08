// @ts-check
// Subtasks or child work items.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, columnResizer, useColumnWidths } from '@ostack/ui/index.js';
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
    // Priority, Assignee and Status; Work takes the rest.
    const columns = useColumnWidths('child-columns', [96, 160, 144], 240);
    /** A heading whose left border can be dragged, or moved with the arrow keys. @param {string} name @param {number} index */
    const head = (name, index) => html`<th class="table-head relative">${columnResizer(columns, index, name)}${name}</th>`;
    /** The row whose edit button takes the cursor back after the keyboard ends a rename. */
    const focus = { key: '' };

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
                () => html`<table
                  class="table-resizable w-full border-collapse text-sm"
                  style=${() => ({ minWidth: `${columns.minWidth()}px` })}
                >
                  <colgroup>
                    <col />
                    ${[1, 2, 3].map((i) => html`<col style=${() => ({ width: `${columns.width(i)}px` })} />`)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th class="table-head pl-3">Work</th>
                      ${head('Priority', 1)} ${head('Assignee', 2)} ${head('Status', 3)}
                    </tr>
                  </thead>
                  <tbody>
                    ${each(
                      items,
                      (c) => c.key,
                      (c) => childItemRow(c, { work, rename: children.rename, focus }),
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
